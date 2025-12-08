import { Test, TestingModule } from '@nestjs/testing';
import { TasksService } from './tasks.service';
import { PrismaService } from '../prisma/prisma.service';
import { TaskStatus } from 'shared-types';
import { Decimal } from '@prisma/client/runtime/library';

/**
 * Performance Tests for TasksService
 * Tests query execution time and verifies only 1 UPDATE query per drag operation
 */
describe('TasksService Performance', () => {
  let service: TasksService;
  let prismaService: PrismaService;

  const mockPrismaService = {
    task: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TasksService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<TasksService>(TasksService);
    prismaService = module.get<PrismaService>(PrismaService);

    jest.clearAllMocks();
  });

  const createMockTasks = (count: number, userId: string) => {
    return Array.from({ length: count }, (_, i) => ({
      id: `task-${i + 1}`,
      title: `Task ${i + 1}`,
      description: `Description ${i + 1}`,
      status: TaskStatus.TODO,
      userId,
      position: new Decimal(i + 1),
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
  };

  describe('Reordering Performance - Query Count Verification', () => {
    const testCases = [
      { taskCount: 100, description: '100 tasks' },
      { taskCount: 1000, description: '1,000 tasks' },
      { taskCount: 10000, description: '10,000 tasks' },
    ];

    testCases.forEach(({ taskCount, description }) => {
      it(`should perform only 1 UPDATE query when reordering with ${description}`, async () => {
        const userId = 'user-1';
        const tasks = createMockTasks(taskCount, userId);
        
        const reorderDto = {
          taskId: 'task-50',
          targetTaskId: 'task-25',
          position: 'before' as const,
        };

        const taskToMove = tasks[49]; // task-50
        const targetTask = tasks[24]; // task-25
        const taskBefore = tasks[23]; // task-24

        mockPrismaService.task.findUnique
          .mockResolvedValueOnce(taskToMove)
          .mockResolvedValueOnce(targetTask);

        mockPrismaService.task.findFirst
          .mockResolvedValueOnce(taskBefore)
          .mockResolvedValueOnce(null); // No collision

        mockPrismaService.task.update.mockResolvedValue({
          ...taskToMove,
          position: new Decimal(24.5),
        });

        mockPrismaService.task.findMany.mockResolvedValue(tasks);

        const startTime = performance.now();
        await service.reorder(userId, reorderDto);
        const endTime = performance.now();
        const executionTime = endTime - startTime;

        // Verify only 1 UPDATE query
        expect(mockPrismaService.task.update).toHaveBeenCalledTimes(1);
        expect(mockPrismaService.$transaction).not.toHaveBeenCalled();

        // Log performance metrics
        console.log(`\n[${description}] Reorder Performance:`);
        console.log(`  Execution Time: ${executionTime.toFixed(2)}ms`);
        console.log(`  UPDATE Queries: 1`);
        console.log(`  SELECT Queries: ${mockPrismaService.task.findUnique.mock.calls.length + mockPrismaService.task.findFirst.mock.calls.length + 1}`);

        // Performance assertions
        expect(executionTime).toBeLessThan(100); // Should be very fast (< 100ms)
      });
    });
  });

  describe('FindAll Performance', () => {
    const testCases = [
      { taskCount: 100, description: '100 tasks' },
      { taskCount: 1000, description: '1,000 tasks' },
      { taskCount: 10000, description: '10,000 tasks' },
    ];

    testCases.forEach(({ taskCount, description }) => {
      it(`should efficiently fetch all tasks with ${description}`, async () => {
        const userId = 'user-1';
        const tasks = createMockTasks(taskCount, userId);

        mockPrismaService.task.findMany.mockResolvedValue(tasks);

        const startTime = performance.now();
        const result = await service.findAll(userId);
        const endTime = performance.now();
        const executionTime = endTime - startTime;

        expect(result).toHaveLength(taskCount);
        expect(mockPrismaService.task.findMany).toHaveBeenCalledTimes(1);

        console.log(`\n[${description}] FindAll Performance:`);
        console.log(`  Execution Time: ${executionTime.toFixed(2)}ms`);
        console.log(`  Tasks Returned: ${taskCount}`);
        console.log(`  Time per Task: ${(executionTime / taskCount).toFixed(4)}ms`);
      });
    });
  });

  describe('Create Task Performance', () => {
    const testCases = [
      { taskCount: 100, description: '100 existing tasks' },
      { taskCount: 1000, description: '1,000 existing tasks' },
      { taskCount: 10000, description: '10,000 existing tasks' },
    ];

    testCases.forEach(({ taskCount, description }) => {
      it(`should efficiently create task with ${description}`, async () => {
        const userId = 'user-1';
        const existingTasks = createMockTasks(taskCount, userId);
        const lastTask = existingTasks[existingTasks.length - 1];

        const createTaskDto = {
          title: 'New Task',
          description: 'New Description',
          status: TaskStatus.TODO,
        };

        mockPrismaService.task.findFirst.mockResolvedValue(lastTask);
        mockPrismaService.task.create.mockResolvedValue({
          id: 'new-task',
          ...createTaskDto,
          userId,
          position: new Decimal(taskCount + 1),
          createdAt: new Date(),
          updatedAt: new Date(),
        });

        const startTime = performance.now();
        await service.create(userId, createTaskDto);
        const endTime = performance.now();
        const executionTime = endTime - startTime;

        expect(mockPrismaService.task.create).toHaveBeenCalledTimes(1);

        console.log(`\n[${description}] Create Task Performance:`);
        console.log(`  Execution Time: ${executionTime.toFixed(2)}ms`);
        console.log(`  Queries: 1 SELECT (findFirst) + 1 INSERT`);
      });
    });
  });
});

