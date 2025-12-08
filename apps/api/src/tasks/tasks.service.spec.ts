import { Test, TestingModule } from '@nestjs/testing';
import { TasksService } from './tasks.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { TaskStatus } from 'shared-types';
import { Decimal } from '@prisma/client/runtime/library';

describe('TasksService', () => {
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

  describe('create', () => {
    it('should create a task with position 1.0 when user has no tasks', async () => {
      const userId = 'user-1';
      const createTaskDto = {
        title: 'Test Task',
        description: 'Test Description',
        status: TaskStatus.TODO,
      };

      mockPrismaService.task.findFirst.mockResolvedValue(null);
      mockPrismaService.task.create.mockResolvedValue({
        id: 'task-1',
        ...createTaskDto,
        userId,
        position: new Decimal(1.0),
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const result = await service.create(userId, createTaskDto);

      expect(mockPrismaService.task.findFirst).toHaveBeenCalledWith({
        where: { userId },
        orderBy: { position: 'desc' },
      });
      expect(mockPrismaService.task.create).toHaveBeenCalledWith({
        data: {
          ...createTaskDto,
          userId,
          position: new Decimal(1.0),
        },
      });
      expect(result.title).toBe(createTaskDto.title);
      expect(result.status).toBe(createTaskDto.status);
    });

    it('should create a task with incremented position when user has existing tasks', async () => {
      const userId = 'user-1';
      const createTaskDto = {
        title: 'New Task',
        description: 'New Description',
        status: TaskStatus.IN_PROGRESS,
      };

      mockPrismaService.task.findFirst.mockResolvedValue({
        id: 'existing-task',
        position: new Decimal(5.0),
      });
      mockPrismaService.task.create.mockResolvedValue({
        id: 'task-2',
        ...createTaskDto,
        userId,
        position: new Decimal(6.0),
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const result = await service.create(userId, createTaskDto);

      expect(mockPrismaService.task.create).toHaveBeenCalledWith({
        data: {
          ...createTaskDto,
          userId,
          position: new Decimal(6.0),
        },
      });
      expect(result.position).toBe(6.0);
    });
  });

  describe('update', () => {
    it('should update a task with new title, description, and status', async () => {
      const userId = 'user-1';
      const taskId = 'task-1';
      const updateTaskDto = {
        title: 'Updated Title',
        description: 'Updated Description',
        status: TaskStatus.DONE,
      };

      const existingTask = {
        id: taskId,
        title: 'Old Title',
        description: 'Old Description',
        status: TaskStatus.TODO,
        userId,
        position: new Decimal(1.0),
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrismaService.task.findUnique.mockResolvedValue(existingTask);
      mockPrismaService.task.update.mockResolvedValue({
        ...existingTask,
        ...updateTaskDto,
        updatedAt: new Date(),
      });

      const result = await service.update(taskId, userId, updateTaskDto);

      expect(mockPrismaService.task.findUnique).toHaveBeenCalledWith({
        where: { id: taskId },
      });
      expect(mockPrismaService.task.update).toHaveBeenCalledWith({
        where: { id: taskId },
        data: updateTaskDto,
      });
      expect(result.title).toBe(updateTaskDto.title);
      expect(result.description).toBe(updateTaskDto.description);
      expect(result.status).toBe(updateTaskDto.status);
    });

    it('should throw NotFoundException when task does not exist', async () => {
      const userId = 'user-1';
      const taskId = 'non-existent-task';
      const updateTaskDto = { title: 'Updated Title' };

      mockPrismaService.task.findUnique.mockResolvedValue(null);

      await expect(service.update(taskId, userId, updateTaskDto)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw ForbiddenException when user does not own the task', async () => {
      const userId = 'user-1';
      const taskId = 'task-1';
      const updateTaskDto = { title: 'Updated Title' };

      const existingTask = {
        id: taskId,
        title: 'Task',
        userId: 'different-user',
        position: new Decimal(1.0),
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrismaService.task.findUnique.mockResolvedValue(existingTask);

      await expect(service.update(taskId, userId, updateTaskDto)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('remove', () => {
    it('should delete a task successfully', async () => {
      const userId = 'user-1';
      const taskId = 'task-1';

      const existingTask = {
        id: taskId,
        title: 'Task to Delete',
        userId,
        position: new Decimal(1.0),
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrismaService.task.findUnique.mockResolvedValue(existingTask);
      mockPrismaService.task.delete.mockResolvedValue(existingTask);

      await service.remove(taskId, userId);

      expect(mockPrismaService.task.findUnique).toHaveBeenCalledWith({
        where: { id: taskId },
      });
      expect(mockPrismaService.task.delete).toHaveBeenCalledWith({
        where: { id: taskId },
      });
    });

    it('should throw NotFoundException when task does not exist', async () => {
      const userId = 'user-1';
      const taskId = 'non-existent-task';

      mockPrismaService.task.findUnique.mockResolvedValue(null);

      await expect(service.remove(taskId, userId)).rejects.toThrow(NotFoundException);
    });
  });

  describe('reorder', () => {
    it('should reorder task using midpoint insertion when moving before another task', async () => {
      const userId = 'user-1';
      const reorderDto = {
        taskId: 'task-1',
        targetTaskId: 'task-2',
        position: 'before' as const,
      };

      const task1 = {
        id: 'task-1',
        title: 'Task 1',
        userId,
        position: new Decimal(2.0),
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const task2 = {
        id: 'task-2',
        title: 'Task 2',
        userId,
        position: new Decimal(3.0),
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const taskBefore = {
        id: 'task-0',
        title: 'Task 0',
        userId,
        position: new Decimal(1.0),
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrismaService.task.findUnique
        .mockResolvedValueOnce(task1) // For task being moved
        .mockResolvedValueOnce(task2); // For target task

      // Mock findFirst for "before" logic - finds task before target (taskBefore)
      mockPrismaService.task.findFirst
        .mockResolvedValueOnce(taskBefore) // For finding task before target
        .mockResolvedValueOnce(null); // For checking if position exists (no conflict)
      
      mockPrismaService.task.update.mockResolvedValue({
        ...task1,
        position: new Decimal(2.0), // Midpoint between 1.0 (taskBefore) and 3.0 (task2)
      });
      
      mockPrismaService.task.findMany.mockResolvedValue([
        { ...taskBefore, status: TaskStatus.TODO },
        { ...task1, position: new Decimal(2.0), status: TaskStatus.TODO },
        { ...task2, status: TaskStatus.TODO },
      ]);

      const result = await service.reorder(userId, reorderDto);

      expect(mockPrismaService.task.update).toHaveBeenCalledWith({
        where: { id: 'task-1' },
        data: { position: new Decimal(2.0) },
      });
      expect(result).toHaveLength(3);
    });

    it('should reorder task using midpoint insertion when moving after another task', async () => {
      const userId = 'user-1';
      const reorderDto = {
        taskId: 'task-1',
        targetTaskId: 'task-2',
        position: 'after' as const,
      };

      const task1 = {
        id: 'task-1',
        title: 'Task 1',
        userId,
        position: new Decimal(1.0),
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const task2 = {
        id: 'task-2',
        title: 'Task 2',
        userId,
        position: new Decimal(2.0),
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const taskAfter = {
        id: 'task-3',
        title: 'Task 3',
        userId,
        position: new Decimal(3.0),
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrismaService.task.findUnique
        .mockResolvedValueOnce(task1)
        .mockResolvedValueOnce(task2);

      // Mock findFirst for "after" logic - finds task after target (taskAfter)
      mockPrismaService.task.findFirst
        .mockResolvedValueOnce(taskAfter) // For finding task after target
        .mockResolvedValueOnce(null); // For checking if position exists (no conflict)
      
      mockPrismaService.task.update.mockResolvedValue({
        ...task1,
        position: new Decimal(2.5), // Midpoint between 2.0 (task2) and 3.0 (taskAfter)
      });
      
      mockPrismaService.task.findMany.mockResolvedValue([
        { ...task2, status: TaskStatus.TODO },
        { ...task1, position: new Decimal(2.5), status: TaskStatus.TODO },
        { ...taskAfter, status: TaskStatus.TODO },
      ]);

      const result = await service.reorder(userId, reorderDto);

      expect(mockPrismaService.task.update).toHaveBeenCalledWith({
        where: { id: 'task-1' },
        data: { position: new Decimal(2.5) },
      });
      expect(result).toHaveLength(3);
    });

    it('should perform only 1 UPDATE query when reordering a task', async () => {
      const userId = 'user-1';
      const reorderDto = {
        taskId: 'task-1',
        targetTaskId: 'task-2',
        position: 'before' as const,
      };

      const task1 = {
        id: 'task-1',
        title: 'Task 1',
        userId,
        position: new Decimal(2.0),
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const task2 = {
        id: 'task-2',
        title: 'Task 2',
        userId,
        position: new Decimal(3.0),
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const taskBefore = {
        id: 'task-0',
        title: 'Task 0',
        userId,
        position: new Decimal(1.0),
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrismaService.task.findUnique
        .mockResolvedValueOnce(task1) // For task being moved
        .mockResolvedValueOnce(task2); // For target task

      mockPrismaService.task.findFirst
        .mockResolvedValueOnce(taskBefore) // For finding task before target
        .mockResolvedValueOnce(null); // For checking if position exists (no conflict)

      mockPrismaService.task.update.mockResolvedValue({
        ...task1,
        position: new Decimal(2.0),
      });

      mockPrismaService.task.findMany.mockResolvedValue([
        { ...taskBefore, status: TaskStatus.TODO },
        { ...task1, position: new Decimal(2.0), status: TaskStatus.TODO },
        { ...task2, status: TaskStatus.TODO },
      ]);

      await service.reorder(userId, reorderDto);

      // Verify that update was called exactly once
      expect(mockPrismaService.task.update).toHaveBeenCalledTimes(1);
      
      // Verify the update was called with correct parameters
      expect(mockPrismaService.task.update).toHaveBeenCalledWith({
        where: { id: 'task-1' },
        data: { position: new Decimal(2.0) },
      });

      // Verify no transaction was used (no rebalancing needed)
      expect(mockPrismaService.$transaction).not.toHaveBeenCalled();
    });

    it('should perform only 1 UPDATE query when reordering with newPosition', async () => {
      const userId = 'user-1';
      const reorderDto = {
        taskId: 'task-1',
        newPosition: 5.0,
      };

      const task1 = {
        id: 'task-1',
        title: 'Task 1',
        userId,
        position: new Decimal(2.0),
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrismaService.task.findUnique.mockResolvedValueOnce(task1);
      mockPrismaService.task.findFirst.mockResolvedValueOnce(null); // No collision
      mockPrismaService.task.update.mockResolvedValue({
        ...task1,
        position: new Decimal(5.0),
      });
      mockPrismaService.task.findMany.mockResolvedValue([
        { ...task1, position: new Decimal(5.0), status: TaskStatus.TODO },
      ]);

      await service.reorder(userId, reorderDto);

      // Verify that update was called exactly once
      expect(mockPrismaService.task.update).toHaveBeenCalledTimes(1);
      expect(mockPrismaService.task.update).toHaveBeenCalledWith({
        where: { id: 'task-1' },
        data: { position: new Decimal(5.0) },
      });
    });
  });
});

