import { HttpStatus } from '@nestjs/common';
import type { ResumeGeneration } from '../../../../database/entities/resume-generations.entity';
import { GenerationRenderService } from './generation-render.service';
import { generation } from '../../../../test-support/generation-detail-fixtures';

function setup(
  options: { affected?: number; uploadedKey?: string | null } = {},
) {
  const row = generation({ pdf_s3_key: 'tailored-resumes/user-a/old.pdf' });
  const execute = jest
    .fn()
    .mockResolvedValue({ affected: options.affected ?? 1 });
  const queryBuilder = {
    update: jest.fn().mockReturnThis(),
    set: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    execute,
  };
  const repository = {
    findOne: jest.fn(({ where }: { where: Partial<ResumeGeneration> }) =>
      Promise.resolve(
        where.id === row.id && where.user_id === row.user_id ? row : null,
      ),
    ),
    createQueryBuilder: jest.fn(() => queryBuilder),
  };
  const templates = {
    validateTemplateExists: jest.fn((id: string) =>
      Promise.resolve(id === 'tpl-2'),
    ),
  };
  const renderer = {
    render: jest
      .fn()
      .mockResolvedValue({ buffer: Buffer.from('pdf'), pageCount: 2 }),
  };
  const storage = {
    uploadGeneratedPdf: jest
      .fn()
      .mockResolvedValue(
        options.uploadedKey === undefined
          ? 'tailored-resumes/user-a/new.pdf'
          : options.uploadedKey,
      ),
    getBucketForTailoredPdfs: jest.fn().mockReturnValue('bucket'),
  };
  const s3 = { deleteObject: jest.fn().mockResolvedValue(undefined) };
  const throttle = { assertCanRender: jest.fn().mockResolvedValue(undefined) };
  const service = new GenerationRenderService(
    repository as never,
    templates as never,
    renderer as never,
    storage as never,
    s3 as never,
    throttle as never,
  );
  return { service, queryBuilder, renderer, storage, s3, throttle };
}

describe('GenerationRenderService (J9)', () => {
  it('re-renders the stored content, swaps the PDF and deletes the old one', async () => {
    const { service, queryBuilder, renderer, s3 } = setup();

    const result = await service.renderWithTemplate('gen-1', 'user-a', 'tpl-2');

    expect(result).toEqual({ templateId: 'tpl-2', pageCount: 2 });
    expect(renderer.render).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'gen-1' }),
      'tpl-2',
    );
    expect(queryBuilder.set).toHaveBeenCalledWith({
      template_id: 'tpl-2',
      pdf_s3_key: 'tailored-resumes/user-a/new.pdf',
      page_count: 2,
    });
    expect(s3.deleteObject).toHaveBeenCalledWith({
      bucketName: 'bucket',
      key: 'tailored-resumes/user-a/old.pdf',
    });
    expect(JSON.stringify(result)).not.toContain('tailored-resumes');
  });

  it("another user's generation is not found", async () => {
    const { service, renderer } = setup();
    await expect(
      service.renderWithTemplate('gen-1', 'user-b', 'tpl-2'),
    ).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });
    expect(renderer.render).not.toHaveBeenCalled();
  });

  it('an unknown template is a 400', async () => {
    const { service, renderer } = setup();
    await expect(
      service.renderWithTemplate('gen-1', 'user-a', 'tpl-unknown'),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });
    expect(renderer.render).not.toHaveBeenCalled();
  });

  it('keeps the old PDF when the new one cannot be stored (502)', async () => {
    const { service, queryBuilder, s3 } = setup({ uploadedKey: null });
    await expect(
      service.renderWithTemplate('gen-1', 'user-a', 'tpl-2'),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_GATEWAY });
    expect(queryBuilder.execute).not.toHaveBeenCalled();
    expect(s3.deleteObject).not.toHaveBeenCalled();
  });

  it('a concurrent change wins: 409 and our new object is removed', async () => {
    const { service, s3 } = setup({ affected: 0 });
    await expect(
      service.renderWithTemplate('gen-1', 'user-a', 'tpl-2'),
    ).rejects.toMatchObject({ status: HttpStatus.CONFLICT });
    expect(s3.deleteObject).toHaveBeenCalledWith({
      bucketName: 'bucket',
      key: 'tailored-resumes/user-a/new.pdf',
    });
  });

  it('checks the hourly limit before any work', async () => {
    const { service, throttle, renderer } = setup();
    throttle.assertCanRender.mockRejectedValue(new Error('429'));
    await expect(
      service.renderWithTemplate('gen-1', 'user-a', 'tpl-2'),
    ).rejects.toThrow('429');
    expect(renderer.render).not.toHaveBeenCalled();
  });
});
