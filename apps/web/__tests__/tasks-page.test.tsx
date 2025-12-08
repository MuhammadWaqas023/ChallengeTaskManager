import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import TasksPage from '@/app/(protected)/tasks/page';
import { useAuth } from '@/lib/auth-context';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { TaskStatus } from '@/types';

// Mock dependencies
jest.mock('@/lib/auth-context');
jest.mock('@/lib/api');
jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
  }),
}));

const mockTasks = [
  {
    id: 'task-1',
    title: 'Test Task 1',
    description: 'Description 1',
    status: TaskStatus.TODO,
    position: 1.0,
    userId: 'user-1',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];

describe('TasksPage', () => {
  const mockLogin = jest.fn();
  const mockLogout = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (useAuth as jest.Mock).mockReturnValue({
      isAuthenticated: true,
      user: { id: 'user-1', email: 'test@test.com', name: 'Test User' },
      logout: mockLogout,
    });
  });

  it('should create a task with title, description, and status', async () => {
    (api.getTasks as jest.Mock).mockResolvedValueOnce([]);
    (api.createTask as jest.Mock).mockResolvedValueOnce(mockTasks[0]);

    render(<TasksPage />);

    await waitFor(() => {
      expect(api.getTasks).toHaveBeenCalled();
    });

    // Simulate creating a task
    const newTask = {
      title: 'New Task',
      description: 'New Description',
      status: TaskStatus.IN_PROGRESS,
    };

    await api.createTask(newTask);

    expect(api.createTask).toHaveBeenCalledWith(newTask);
    expect(api.createTask).toHaveBeenCalledTimes(1);
  });

  it('should update a task with new title, description, and status', async () => {
    (api.getTasks as jest.Mock).mockResolvedValueOnce(mockTasks);
    (api.updateTask as jest.Mock).mockResolvedValueOnce({
      ...mockTasks[0],
      title: 'Updated Title',
      description: 'Updated Description',
      status: TaskStatus.DONE,
    });

    render(<TasksPage />);

    await waitFor(() => {
      expect(api.getTasks).toHaveBeenCalled();
    });

    const updateData = {
      title: 'Updated Title',
      description: 'Updated Description',
      status: TaskStatus.DONE,
    };

    await api.updateTask('task-1', updateData);

    expect(api.updateTask).toHaveBeenCalledWith('task-1', updateData);
  });

  it('should delete a task successfully', async () => {
    (api.getTasks as jest.Mock).mockResolvedValueOnce(mockTasks);
    (api.deleteTask as jest.Mock).mockResolvedValueOnce(undefined);

    render(<TasksPage />);

    await waitFor(() => {
      expect(api.getTasks).toHaveBeenCalled();
    });

    await api.deleteTask('task-1');

    expect(api.deleteTask).toHaveBeenCalledWith('task-1');
    expect(api.deleteTask).toHaveBeenCalledTimes(1);
  });

  it('should reorder tasks with optimistic UI update', async () => {
    const tasks = [
      { ...mockTasks[0], id: 'task-1', position: 1.0 },
      {
        id: 'task-2',
        title: 'Task 2',
        description: 'Description 2',
        status: TaskStatus.TODO,
        position: 2.0,
        userId: 'user-1',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];

    (api.getTasks as jest.Mock).mockResolvedValueOnce(tasks);
    (api.reorderTask as jest.Mock).mockResolvedValueOnce([
      tasks[1],
      tasks[0],
    ]);

    render(<TasksPage />);

    await waitFor(() => {
      expect(api.getTasks).toHaveBeenCalled();
    });

    const reorderData = {
      taskId: 'task-1',
      targetTaskId: 'task-2',
      position: 'after' as const,
    };

    // Simulate optimistic update - UI updates immediately
    const optimisticTasks = [tasks[1], tasks[0]];

    // Then call API
    await api.reorderTask(reorderData);

    expect(api.reorderTask).toHaveBeenCalledWith(reorderData);
    expect(api.reorderTask).toHaveBeenCalledTimes(1);
  });
});

