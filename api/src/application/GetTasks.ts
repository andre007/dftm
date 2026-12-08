import { PAGE_SIZE_MAX, type TaskRepo, type TasksPage } from '../domain/task';
import type { Logger } from './logger';

interface Dependencies {
  taskRepository: TaskRepo;
  logger: Logger;
}

export class GetTasks {
  private readonly taskRepository: TaskRepo;
  private readonly logger: Logger;
  constructor({ taskRepository, logger }: Dependencies) {
    this.taskRepository = taskRepository;
    this.logger = logger;
  }

  

  async execute(limit?: number, nextToken?: string): Promise<TasksPage> {
    const taskPage =  await this.taskRepository.getTasks({
      limit: Math.min(limit ?? PAGE_SIZE_MAX, PAGE_SIZE_MAX),
      nextToken,
    });
    this.logger.info({ responseTaskCount: taskPage.data.length }, 'Responded with tasks');
    return taskPage;
  }
}
