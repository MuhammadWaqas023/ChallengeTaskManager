import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { ReorderTaskDto } from './dto/reorder-task.dto';
import { TaskDto } from 'shared-types';
import { Prisma } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

@Injectable()
export class TasksService {
  constructor(private prisma: PrismaService) {}

  async create(userId: string, createTaskDto: CreateTaskDto): Promise<TaskDto> {
    // Get the maximum position for user's tasks
    const maxPositionTask = await this.prisma.task.findFirst({
      where: { userId },
      orderBy: { position: 'desc' },
    });

    // Calculate new position (start at 1.0 if no tasks exist)
    const newPosition = maxPositionTask
      ? new Decimal(maxPositionTask.position.toNumber() + 1.0)
      : new Decimal(1.0);

    const task = await this.prisma.task.create({
      data: {
        ...createTaskDto,
        userId,
        position: newPosition,
      },
    });

    return this.mapToDto(task);
  }

  async findAll(userId: string): Promise<TaskDto[]> {
    const tasks = await this.prisma.task.findMany({
      where: { userId },
      orderBy: { position: 'asc' },
    });

    return tasks.map((task) => this.mapToDto(task));
  }

  async findOne(id: string, userId: string): Promise<TaskDto> {
    const task = await this.prisma.task.findUnique({
      where: { id },
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    if (task.userId !== userId) {
      throw new ForbiddenException('You do not have access to this task');
    }

    return this.mapToDto(task);
  }

  async update(id: string, userId: string, updateTaskDto: UpdateTaskDto): Promise<TaskDto> {
    const task = await this.prisma.task.findUnique({
      where: { id },
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    if (task.userId !== userId) {
      throw new ForbiddenException('You do not have access to this task');
    }

    const updatedTask = await this.prisma.task.update({
      where: { id },
      data: updateTaskDto,
    });

    return this.mapToDto(updatedTask);
  }

  async remove(id: string, userId: string): Promise<void> {
    const task = await this.prisma.task.findUnique({
      where: { id },
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    if (task.userId !== userId) {
      throw new ForbiddenException('You do not have access to this task');
    }

    await this.prisma.task.delete({
      where: { id },
    });
  }

  async reorder(userId: string, reorderDto: ReorderTaskDto): Promise<TaskDto[]> {
    const { taskId, targetTaskId, position, newPosition } = reorderDto;

    // Verify the task exists and belongs to the user
    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    if (task.userId !== userId) {
      throw new ForbiddenException('You do not have access to this task');
    }

    let calculatedPosition: Decimal;

    if (newPosition !== undefined) {
      // Direct position assignment
      calculatedPosition = new Decimal(newPosition);
    } else if (targetTaskId && position) {
      // Relative positioning (before/after target task)
      const targetTask = await this.prisma.task.findUnique({
        where: { id: targetTaskId },
      });

      if (!targetTask) {
        throw new NotFoundException('Target task not found');
      }

      if (targetTask.userId !== userId) {
        throw new ForbiddenException(
          'You do not have access to the target task',
        );
      }

      if (position === 'before') {
        // Find the task before the target
        const taskBefore = await this.prisma.task.findFirst({
          where: {
            userId,
            position: { lt: targetTask.position },
          },
          orderBy: { position: 'desc' },
        });

        if (taskBefore) {
          // Insert between taskBefore and targetTask
          const beforePos = taskBefore.position.toNumber();
          const targetPos = targetTask.position.toNumber();
          calculatedPosition = new Decimal((beforePos + targetPos) / 2);
        } else {
          // Insert at the beginning
          calculatedPosition = new Decimal(
            targetTask.position.toNumber() - 1.0,
          );
        }
      } else {
        // position === 'after'
        // Find the task after the target
        const taskAfter = await this.prisma.task.findFirst({
          where: {
            userId,
            position: { gt: targetTask.position },
          },
          orderBy: { position: 'asc' },
        });

        if (taskAfter) {
          // Insert between targetTask and taskAfter
          const targetPos = targetTask.position.toNumber();
          const afterPos = taskAfter.position.toNumber();
          calculatedPosition = new Decimal((targetPos + afterPos) / 2);
        } else {
          // Insert at the end
          calculatedPosition = new Decimal(
            targetTask.position.toNumber() + 1.0,
          );
        }
      }
    } else {
      throw new BadRequestException(
        'Either newPosition or (targetTaskId and position) must be provided',
      );
    }

    // Check if we need to rebalance (if calculated position is too close to another)
    // This is a safety check - in practice, decimal precision should be sufficient
    const precision = 0.0000001;
    const existingTask = await this.prisma.task.findFirst({
      where: {
        userId,
        id: { not: taskId },
        position: {
          gte: new Decimal(calculatedPosition.toNumber() - precision),
          lte: new Decimal(calculatedPosition.toNumber() + precision),
        },
      },
    });

    if (existingTask) {
      // Rebalance: redistribute positions
      await this.rebalancePositions(userId);
      // Recalculate after rebalancing
      return this.reorder(userId, reorderDto);
    }

    // Update the task position
    await this.prisma.task.update({
      where: { id: taskId },
      data: { position: calculatedPosition },
    });

    // Return all tasks in order
    return this.findAll(userId);
  }

  private async rebalancePositions(userId: string): Promise<void> {
    // Get all tasks ordered by current position
    const tasks = await this.prisma.task.findMany({
      where: { userId },
      orderBy: { position: 'asc' },
    });

    // Redistribute with integer positions (1.0, 2.0, 3.0, ...)
    const updates = tasks.map((task, index) =>
      this.prisma.task.update({
        where: { id: task.id },
        data: { position: new Decimal(index + 1) },
      }),
    );

    await this.prisma.$transaction(updates);
  }

  private mapToDto(task: any): TaskDto {
    return {
      id: task.id,
      title: task.title,
      description: task.description,
      status: task.status,
      position: task.position.toNumber(),
      userId: task.userId,
      createdAt: task.createdAt,
      updatedAt: task.updatedAt,
    };
  }
}
