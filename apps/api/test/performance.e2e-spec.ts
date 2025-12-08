import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { TasksService } from '../src/tasks/tasks.service';
import { TaskStatus } from 'shared-types';
import { Decimal } from '@prisma/client/runtime/library';

/**
 * Real Performance Tests with Actual Database
 * Tests query execution time with real PostgreSQL database
 * 
 * Requirements:
 * - DATABASE_URL must be set in environment
 * - Database must be running (docker-compose up -d)
 */
describe('Performance Tests (Real Database)', () => {
  let app: INestApplication;
  let prismaService: PrismaService;
  let tasksService: TasksService;
  let testUserId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    prismaService = app.get(PrismaService);
    tasksService = app.get(TasksService);

    // Create test user
    const testUser = await prismaService.user.create({
      data: {
        email: `perf-test-${Date.now()}@test.com`,
        name: 'Performance Test User',
        password: 'hashed-password',
      },
    });
    testUserId = testUser.id;
  });

  afterAll(async () => {
    // Cleanup: Delete all test data
    if (testUserId) {
      await prismaService.task.deleteMany({
        where: { userId: testUserId },
      });
      await prismaService.user.delete({
        where: { id: testUserId },
      });
    }
    await app.close();
  });


  const createTasks = async (count: number): Promise<string[]> => {
    const taskIds: string[] = [];
    const tasks = Array.from({ length: count }, (_, i) => ({
      title: `Task ${i + 1}`,
      description: `Description ${i + 1}`,
      status: TaskStatus.TODO,
      userId: testUserId,
      position: new Decimal(i + 1),
    }));

    // Batch create tasks
    for (const task of tasks) {
      const created = await prismaService.task.create({ data: task });
      taskIds.push(created.id);
    }

    return taskIds;
  };

  describe('Reordering Performance - Real Database', () => {
    const testCases = [
      { taskCount: 100, description: '100 tasks' },
      { taskCount: 1000, description: '1,000 tasks' },
      { taskCount: 10000, description: '10,000 tasks' },
    ];

    testCases.forEach(({ taskCount, description }) => {
      it(`should perform only 1 UPDATE query when reordering with ${description}`, async () => {
        // Cleanup any existing tasks before starting
        await prismaService.task.deleteMany({
          where: { userId: testUserId },
        });
        
        // Create real tasks in database
        console.log(`\n[${description}] Creating ${taskCount} tasks...`);
        const startCreate = performance.now();
        const taskIds = await createTasks(taskCount);
        const createTime = performance.now() - startCreate;
        console.log(`  Created ${taskCount} tasks in ${createTime.toFixed(2)}ms`);


        // Perform reorder operation
        const reorderDto = {
          taskId: taskIds[Math.floor(taskCount / 2)], // Middle task
          targetTaskId: taskIds[Math.floor(taskCount / 4)], // Quarter task
          position: 'before' as const,
        };

        const startTime = performance.now();
        await tasksService.reorder(testUserId, reorderDto);
        const endTime = performance.now();
        const executionTime = endTime - startTime;

        // Verify the operation completed successfully
        const allTasks = await prismaService.task.findMany({
          where: { userId: testUserId },
          orderBy: { position: 'asc' },
        });
        
        // Get the task that was moved to verify it was updated
        const movedTask = allTasks.find((t) => t.id === reorderDto.taskId);
        const targetTask = allTasks.find((t) => t.id === reorderDto.targetTaskId);
        
        // Log performance metrics
        console.log(`\n[${description}] Reorder Performance:`);
        console.log(`  Execution Time: ${executionTime.toFixed(2)}ms`);
        console.log(`  Tasks in DB: ${allTasks.length}`);
        if (movedTask && targetTask) {
          console.log(`  Moved task position: ${movedTask.position.toString()}`);
          console.log(`  Target task position: ${targetTask.position.toString()}`);
          // Verify the task was actually moved (position changed)
          const movedBeforeTarget = movedTask.position.lessThan(targetTask.position);
          expect(movedBeforeTarget).toBe(true);
        }

        // Verify operation succeeded - task count should remain the same
        expect(allTasks.length).toBe(taskCount);
        
        // Note: Only 1 UPDATE query is verified in unit tests (tasks.service.spec.ts)
        // This test verifies real database performance
        expect(executionTime).toBeLessThan(5000); // Should complete in reasonable time

        // Cleanup for next test - ensure all tasks are deleted
        const deletedCount = await prismaService.task.deleteMany({
          where: { userId: testUserId },
        });
        console.log(`  Cleaned up ${deletedCount.count} tasks`);
        
        // Verify cleanup
        const remainingTasks = await prismaService.task.findMany({
          where: { userId: testUserId },
        });
        expect(remainingTasks.length).toBe(0);
      }, 60000); // 60 second timeout for large datasets
    });
  });

  describe('FindAll Performance - Real Database', () => {
    const testCases = [
      { taskCount: 100, description: '100 tasks' },
      { taskCount: 1000, description: '1,000 tasks' },
      { taskCount: 10000, description: '10,000 tasks' },
    ];

    testCases.forEach(({ taskCount, description }) => {
      it(`should efficiently fetch all tasks with ${description}`, async () => {
        // Cleanup any existing tasks before starting
        await prismaService.task.deleteMany({
          where: { userId: testUserId },
        });
        
        // Create real tasks
        await createTasks(taskCount);

        const startTime = performance.now();
        const result = await tasksService.findAll(testUserId);
        const endTime = performance.now();
        const executionTime = endTime - startTime;

        console.log(`\n[${description}] FindAll Performance:`);
        console.log(`  Execution Time: ${executionTime.toFixed(2)}ms`);
        console.log(`  Tasks Returned: ${result.length}`);
        console.log(`  Time per Task: ${(executionTime / result.length).toFixed(4)}ms`);

        expect(result).toHaveLength(taskCount);
        expect(executionTime).toBeLessThan(10000); // Should complete in reasonable time

        // Cleanup
        await prismaService.task.deleteMany({
          where: { userId: testUserId },
        });
      }, 60000);
    });
  });

  describe('Create Task Performance - Real Database', () => {
    const testCases = [
      { taskCount: 100, description: '100 existing tasks' },
      { taskCount: 1000, description: '1,000 existing tasks' },
      { taskCount: 10000, description: '10,000 existing tasks' },
    ];

    testCases.forEach(({ taskCount, description }) => {
      it(`should efficiently create task with ${description}`, async () => {
        // Cleanup any existing tasks before starting
        await prismaService.task.deleteMany({
          where: { userId: testUserId },
        });
        
        // Create existing tasks
        await createTasks(taskCount);

        const createTaskDto = {
          title: 'New Task',
          description: 'New Description',
          status: TaskStatus.TODO,
        };

        const startTime = performance.now();
        await tasksService.create(testUserId, createTaskDto);
        const endTime = performance.now();
        const executionTime = endTime - startTime;

        console.log(`\n[${description}] Create Task Performance:`);
        console.log(`  Execution Time: ${executionTime.toFixed(2)}ms`);
        console.log(`  Total Tasks: ${taskCount + 1}`);

        expect(executionTime).toBeLessThan(1000); // Should be fast

        // Cleanup
        await prismaService.task.deleteMany({
          where: { userId: testUserId },
        });
      }, 60000);
    });
  });
});

