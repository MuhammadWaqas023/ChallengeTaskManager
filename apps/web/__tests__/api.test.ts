import { api } from '@/lib/api';
import { TaskStatus } from '@/types';

// Mock fetch globally
global.fetch = jest.fn();

describe('API Client', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
  });

  describe('createTask', () => {
    it('should create a task with title, description, and status', async () => {
      const taskData = {
        title: 'Test Task',
        description: 'Test Description',
        status: TaskStatus.TODO,
      };

      const mockTask = {
        id: 'task-1',
        ...taskData,
        position: 1.0,
        userId: 'user-1',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const mockResponse = {
        ok: true,
        json: async () => mockTask,
        text: async () => JSON.stringify(mockTask),
        headers: new Headers({ 'content-type': 'application/json' }),
      };
      (fetch as jest.Mock).mockResolvedValueOnce(mockResponse);

      const result = await api.createTask(taskData);

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('/tasks'),
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify(taskData),
        }),
      );
      expect(result).toEqual(mockTask);
      expect(result.title).toBe(taskData.title);
      expect(result.description).toBe(taskData.description);
      expect(result.status).toBe(taskData.status);
    });
  });

  describe('updateTask', () => {
    it('should update a task with new title, description, and status', async () => {
      const taskId = 'task-1';
      const updateData = {
        title: 'Updated Title',
        description: 'Updated Description',
        status: TaskStatus.IN_PROGRESS,
      };

      const mockUpdatedTask = {
        id: taskId,
        ...updateData,
        position: 1.0,
        userId: 'user-1',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const mockResponse = {
        ok: true,
        json: async () => mockUpdatedTask,
        text: async () => JSON.stringify(mockUpdatedTask),
        headers: new Headers({ 'content-type': 'application/json' }),
      };
      (fetch as jest.Mock).mockResolvedValueOnce(mockResponse);

      const result = await api.updateTask(taskId, updateData);

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining(`/tasks/${taskId}`),
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify(updateData),
        }),
      );
      expect(result.title).toBe(updateData.title);
      expect(result.status).toBe(updateData.status);
    });
  });

  describe('deleteTask', () => {
    it('should delete a task successfully without parsing JSON', async () => {
      const taskId = 'task-1';

      (fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 204,
        text: async () => '',
        headers: new Headers(),
      });

      await api.deleteTask(taskId);

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining(`/tasks/${taskId}`),
        expect.objectContaining({
          method: 'DELETE',
        }),
      );
    });
  });

  describe('reorderTask', () => {
    it('should reorder tasks with optimistic UI update pattern', async () => {
      const reorderData = {
        taskId: 'task-1',
        targetTaskId: 'task-2',
        position: 'before' as const,
      };

      const mockTasks = [
        {
          id: 'task-2',
          title: 'Task 2',
          status: TaskStatus.TODO,
          position: 1.0,
          userId: 'user-1',
          description: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: 'task-1',
          title: 'Task 1',
          status: TaskStatus.TODO,
          position: 0.5,
          userId: 'user-1',
          description: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ];

      const mockResponse = {
        ok: true,
        json: async () => mockTasks,
        text: async () => JSON.stringify(mockTasks),
        headers: new Headers({ 'content-type': 'application/json' }),
      };
      (fetch as jest.Mock).mockResolvedValueOnce(mockResponse);

      const result = await api.reorderTask(reorderData);

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('/tasks/reorder'),
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify(reorderData),
        }),
      );
      expect(result).toHaveLength(2);
      expect(result[0].id).toBe('task-2');
      expect(result[1].id).toBe('task-1');
    });
  });
});

