'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { api } from '@/lib/api';
import { TaskDto, CreateTaskDto, UpdateTaskDto } from '@/types';
import { Button } from '@/components/ui/button';
import { Plus } from 'lucide-react';
import { CreateTaskDialog } from '@/components/create-task-dialog';
import { KanbanBoard } from '@/components/kanban-board';
import { toast } from 'sonner';

export default function TasksPage() {
  const { isAuthenticated, logout } = useAuth();
  const router = useRouter();
  const [tasks, setTasks] = useState<TaskDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskDto | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      router.push('/login');
      return;
    }
    loadTasks();
  }, [isAuthenticated, router]);

  const loadTasks = async () => {
    try {
      const data = await api.getTasks();
      setTasks(data);
    } catch (error) {
      toast.error('Failed to load tasks');
      if (error instanceof Error && error.message.includes('401')) {
        logout();
        router.push('/login');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (data: CreateTaskDto) => {
    try {
      const newTask = await api.createTask(data);
      setTasks((prev) => [...prev, newTask]);
      toast.success('Task created successfully!');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to create task');
      throw error;
    }
  };

  const handleUpdate = async (data: UpdateTaskDto) => {
    if (!editingTask) return;
    try {
      const updatedTask = await api.updateTask(editingTask.id, data);
      setTasks((prev) => prev.map((t) => (t.id === updatedTask.id ? updatedTask : t)));
      toast.success('Task updated successfully!');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to update task');
      throw error;
    }
  };

  const handleDelete = async (taskId: string) => {
    if (!confirm('Are you sure you want to delete this task?')) return;
    try {
      await api.deleteTask(taskId);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      toast.success('Task deleted successfully!');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to delete task');
    }
  };

  const handleEdit = (task: TaskDto) => {
    setEditingTask(task);
    setDialogOpen(true);
  };

  const handleDialogClose = () => {
    setDialogOpen(false);
    setEditingTask(null);
  };

  const handleSave = async (data: CreateTaskDto | UpdateTaskDto) => {
    if (editingTask) {
      await handleUpdate(data as UpdateTaskDto);
    } else {
      await handleCreate(data as CreateTaskDto);
    }
  };

  if (!isAuthenticated) {
    return null;
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div>Loading tasks...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="container mx-auto py-8 px-4">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold">My Tasks</h1>
            <p className="text-muted-foreground mt-2">Manage and organize your tasks</p>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => logout()}>Logout</Button>
            <Button onClick={() => setDialogOpen(true)}>
              <Plus className="mr-2 h-4 w-4" />
              New Task
            </Button>
          </div>
        </div>

        <KanbanBoard
          tasks={tasks}
          onEdit={handleEdit}
          onDelete={handleDelete}
          onTasksChange={(updatedTasks) => {
            setTasks(updatedTasks);
          }}
          onReload={loadTasks}
        />

        <CreateTaskDialog
          open={dialogOpen}
          onOpenChange={handleDialogClose}
          onSave={handleSave}
          task={editingTask}
        />
      </div>
    </div>
  );
}
