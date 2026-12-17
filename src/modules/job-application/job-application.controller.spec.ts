import { JobApplicationController } from './job-application.controller';
import { JobApplicationService } from './job-application.service';
import { JobApplicationResponseService } from './services/job-application-response.service';
import { JobApplicationQueryDto } from './dtos/job-application-query.dto';
import { RequestWithUserContext } from '../../shared/interfaces/request-user.interface';
import { WorkMode } from './enums/work-mode.enum';
import { EmploymentType } from './enums/employment-type.enum';
import { JobBoardSource } from './enums/job-board-source.enum';
import { ApplicationPriority } from './enums/application-priority.enum';

describe('JobApplicationController', () => {
  const userId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const request = {
    userContext: { userId },
  } as unknown as RequestWithUserContext;

  let getJobApplications: jest.Mock;
  let controller: JobApplicationController;

  beforeEach(() => {
    getJobApplications = jest
      .fn()
      .mockResolvedValue({ applications: [], total: 0 });
    controller = new JobApplicationController(
      { getJobApplications } as unknown as JobApplicationService,
      {
        toResponses: jest.fn().mockResolvedValue([]),
      } as unknown as JobApplicationResponseService,
    );
  });

  describe('getJobApplications filter pass-through', () => {
    const filterCases: Array<[keyof JobApplicationQueryDto, unknown]> = [
      ['priority', ApplicationPriority.HIGH],
      ['tag', 'remote-first'],
      ['work_mode', WorkMode.REMOTE],
      ['employment_type', EmploymentType.FULL_TIME],
      ['job_board_source', JobBoardSource.LINKEDIN],
      ['decision_deadline_from', '2026-01-01T00:00:00.000Z'],
      ['decision_deadline_to', '2026-02-01T00:00:00.000Z'],
    ];

    it.each(filterCases)(
      'passes %s through to the service',
      async (filterName, filterValue) => {
        const query = { [filterName]: filterValue } as JobApplicationQueryDto;

        await controller.getJobApplications(query, [], request);

        expect(getJobApplications).toHaveBeenCalledWith(
          expect.objectContaining({
            user_id: userId,
            [filterName]: filterValue,
          }),
        );
      },
    );
  });
});
