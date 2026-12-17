import { Repository } from 'typeorm';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { Resume } from '../../../database/entities/resume.entity';
import { QueueMessage } from '../../../database/entities/queue-message.entity';
import { EnrichedResumeProfile } from '../../../database/entities/enriched-resume-profile.entity';
import { TailoringQuestion } from '../../../database/entities/tailoring-session.entity';
import { QueueMessageStatus } from '../../../shared/enums/queue-message.enum';
import { InMemoryRepository } from '../../../test-support/in-memory-repository';
import { ActiveProfileQuestionsService } from '../../resume-tailoring/services/active-profile-questions.service';
import { ResumeProfileEnrichmentService } from '../../resume-tailoring/services/resume-profile-enrichment.service';
import { TailoredContent } from '../../resume-tailoring/interfaces/resume-extracted-keywords.interface';
import { ActiveResumePaperService } from './active-resume-paper.service';
import { ResumePaper } from '../interfaces/resume-paper.interface';

describe('ActiveResumePaperService (O4)', () => {
  const content = {
    title: 'Engineer',
    contactInfo: {
      name: 'Ada',
      email: 'ada@example.com',
      location: 'London',
      phone: '1',
    },
    summary: 'Builds things',
    skills: {
      languages: ['TypeScript'],
      frameworks: ['NestJS'],
      tools: [],
      databases: [],
      concepts: [],
    },
    experience: [
      {
        company: 'Acme',
        position: 'Dev',
        location: '',
        startDate: '2020',
        endDate: 'Present',
        responsibilities: ['Built APIs', 'Ran on-call', 'Shipped billing'],
        achievements: ['Shipped billing', 'Won hackathon'],
      },
    ],
    education: [],
    certifications: [],
    additionalSections: [],
  } as unknown as TailoredContent;

  let extracts: InMemoryRepository<ExtractedResumeContent>;
  let questions: TailoringQuestion[];
  let profile: Partial<EnrichedResumeProfile> | null;
  let enrichmentJob: Partial<QueueMessage> | null;
  let service: ActiveResumePaperService;

  const question = (
    id: string,
    bulletPointIndex: number,
    userResponse: string | null,
    isAnswered = true,
  ) =>
    ({
      id,
      workExperienceIndex: 0,
      bulletPointIndex,
      userResponse,
      isAnswered,
    }) as TailoringQuestion;

  const activeExtract = (status: QueueMessageStatus, metadata = {}) =>
    ({
      id: 'extract-1',
      userId: 'user-1',
      isActive: true,
      resumeId: 'file-1',
      originalFileName: 'cv.pdf',
      fileSize: 1234,
      createdAt: new Date('2026-12-01'),
      extractedText: 'RAW TEXT',
      structuredContent: content,
      queueMessage: {
        status,
        metadata,
        payload: { s3Url: 'https://bucket/secret.pdf' },
      },
    }) as unknown as ExtractedResumeContent;

  const build = (extract: ExtractedResumeContent) => {
    extracts = new InMemoryRepository([extract]);
    service = new ActiveResumePaperService(
      extracts as unknown as Repository<ExtractedResumeContent>,
      {
        findOne: jest.fn().mockResolvedValue({
          id: 'file-1',
          fileName: 'cv.pdf',
          fileSize: 1234,
          s3Url: 'https://bucket/secret.pdf',
          createdAt: new Date('2026-12-01'),
        }),
      } as unknown as Repository<Resume>,
      {
        findOne: jest.fn(() => Promise.resolve(enrichmentJob)),
      } as unknown as Repository<QueueMessage>,
      {
        findForExtract: jest.fn(() => Promise.resolve(questions)),
      } as unknown as ActiveProfileQuestionsService,
      {
        getProfile: jest.fn(() => Promise.resolve(profile)),
      } as unknown as ResumeProfileEnrichmentService,
    );
  };

  beforeEach(() => {
    questions = [
      question('q-achievement', 3, 'Among 40 teams'),
      question('q-skipped', 1, null),
      question('q-open', 0, null, false),
    ];
    profile = null;
    enrichmentJob = null;
    build(activeExtract(QueueMessageStatus.COMPLETED, { stage: 'done' }));
  });

  it('another user never sees this resume', async () => {
    await expect(service.getActiveResumePaper('user-2')).rejects.toMatchObject({
      response: { errorCode: 'ERR_RESUME_NOT_FOUND' },
    });
  });

  it('mid-reading returns the stage only', async () => {
    build(
      activeExtract(QueueMessageStatus.PROCESSING, { stage: 'finding_roles' }),
    );

    const paper = await service.getActiveResumePaper('user-1');

    expect(Object.keys(paper).sort()).toEqual([
      'failureReason',
      'file',
      'stage',
    ]);
    expect(paper.stage).toBe('finding_roles');
  });

  it('a final failure carries its reason', async () => {
    build(
      activeExtract(QueueMessageStatus.FAILED, {
        stage: 'reading_file',
        failureReason: 'no_text',
      }),
    );

    const paper = await service.getActiveResumePaper('user-1');

    expect(paper).toMatchObject({ stage: 'failed', failureReason: 'no_text' });
  });

  it('never returns the storage URL or the raw text', async () => {
    const paper = await service.getActiveResumePaper('user-1');
    const json = JSON.stringify(paper);

    expect(Object.keys(paper.file).sort()).toEqual(
      [
        'extractId',
        'fileName',
        'fileSizeBytes',
        'pageCount',
        'uploadedAt',
      ].sort(),
    );
    expect(json).not.toContain('s3Url');
    expect(json).not.toContain('secret.pdf');
    expect(json).not.toContain('RAW TEXT');
    expect(json).not.toContain('extractedText');
  });

  it('bullet indices line up with question positions', async () => {
    const paper = (await service.getActiveResumePaper('user-1')) as ResumePaper;
    const bullets = paper.experience[0].bullets;

    expect(bullets.map((b) => b.text)).toEqual([
      'Built APIs',
      'Ran on-call',
      'Shipped billing',
      'Won hackathon',
    ]);
    expect(bullets[3]).toMatchObject({
      questionId: 'q-achievement',
      answered: true,
      answerText: 'Among 40 teams',
    });
    expect(bullets[1]).toMatchObject({
      questionId: 'q-skipped',
      answered: true,
      answerText: null,
    });
    expect(bullets[0]).toMatchObject({ questionId: 'q-open', answered: false });
    expect(bullets[2].questionId).toBeNull();
    expect(paper.questions).toEqual({
      total: 3,
      withAnswer: 1,
      skipped: 1,
      unanswered: 1,
    });
  });

  it('enrichedText is null until enrichment is done', async () => {
    enrichmentJob = { status: QueueMessageStatus.PROCESSING };

    const paper = (await service.getActiveResumePaper('user-1')) as ResumePaper;

    expect(paper.experience[0].bullets[3].enrichedText).toBeNull();
    expect(paper.enrichment.status).toBe('processing');
  });

  it('enrichedText carries the rewritten line once done', async () => {
    const enriched = structuredClone(content);
    enriched.experience[0].achievements[1] = 'Won hackathon among 40 teams';
    profile = {
      enrichedContent: enriched,
      version: 2,
      lastEnrichedAt: new Date('2026-12-02'),
    };
    enrichmentJob = { status: QueueMessageStatus.COMPLETED };

    const paper = (await service.getActiveResumePaper('user-1')) as ResumePaper;

    expect(paper.experience[0].bullets[3].enrichedText).toBe(
      'Won hackathon among 40 teams',
    );
    expect(paper.experience[0].bullets[0].enrichedText).toBeNull();
    expect(paper.enrichment).toEqual({
      status: 'done',
      version: 2,
      lastEnrichedAt: new Date('2026-12-02'),
    });
    expect(paper.contact).toEqual({
      name: 'Ada',
      title: 'Engineer',
      email: 'ada@example.com',
      phone: '1',
      location: 'London',
      links: [],
    });
    expect(paper.skills.flat).toEqual(['TypeScript', 'NestJS']);
  });
});
