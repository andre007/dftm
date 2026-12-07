import { PAGE_SIZE_MAX, type TaskRepo, type TasksPage } from '../domain/task';

interface Dependencies {
  taskRepository: TaskRepo;
}

export class GetTasks {
  constructor({ taskRepository }: Dependencies) {
    this.taskRepository = taskRepository;
  }

  private readonly taskRepository: TaskRepo;

  async execute(limit?: number, nextToken?: string): Promise<TasksPage> {
    return await this.taskRepository.getTasks({
      limit: Math.min(limit ?? PAGE_SIZE_MAX, PAGE_SIZE_MAX),
      nextToken,
    });
  }
}
