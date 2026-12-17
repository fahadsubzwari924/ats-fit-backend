import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Repository } from 'typeorm';
import { UpdateProfileDto } from '../dtos/update-profile.dto';
import { AccountProfileService } from '../services/account-profile.service';
import { User } from '../../../database/entities/user.entity';
import { UserService } from '../user.service';

const invalidFields = async (body: Record<string, unknown>) => {
  const dto = plainToInstance(UpdateProfileDto, body);
  return { dto, fields: (await validate(dto)).map((e) => e.property) };
};

describe('UpdateProfileDto (PATCH /users/me)', () => {
  it('accepts and trims a name', async () => {
    const { dto, fields } = await invalidFields({ full_name: '  Sara Khan ' });
    expect(fields).toEqual([]);
    expect(dto.full_name).toBe('Sara Khan');
  });

  it.each([
    ['missing', {}],
    ['null', { full_name: null }],
    ['empty', { full_name: '' }],
    ['blank', { full_name: '   ' }],
    ['too short', { full_name: ' A ' }],
    ['too long', { full_name: 'x'.repeat(101) }],
    ['not text', { full_name: 42 }],
  ])('rejects a %s name', async (_label, body) => {
    expect((await invalidFields(body)).fields).toEqual(['full_name']);
  });

  it('accepts exactly 100 characters', async () => {
    expect(
      (await invalidFields({ full_name: 'x'.repeat(100) })).fields,
    ).toEqual([]);
  });
});

describe('AccountProfileService.renameAccount', () => {
  const build = (affected: number) => {
    const update = jest.fn().mockResolvedValue({ affected });
    const getCurrentUser = jest.fn().mockResolvedValue({ id: 'u1' });
    const service = new AccountProfileService(
      { update } as unknown as Repository<User>,
      { getCurrentUser } as unknown as UserService,
    );
    return { service, update, getCurrentUser };
  };

  it("updates only the signed-in user's name and returns /users/me", async () => {
    const { service, update, getCurrentUser } = build(1);

    const me = await service.renameAccount('u1', 'Sara Khan');

    expect(update).toHaveBeenCalledWith(
      { id: 'u1', is_active: true },
      { full_name: 'Sara Khan' },
    );
    expect(getCurrentUser).toHaveBeenCalledWith('u1');
    expect(me).toEqual({ id: 'u1' });
  });

  it('throws when the user is missing or inactive', async () => {
    const { service } = build(0);
    await expect(service.renameAccount('gone', 'Sara')).rejects.toThrow(
      'User not found',
    );
  });
});
