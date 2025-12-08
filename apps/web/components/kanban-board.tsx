'use client';

import { TaskDto, TaskStatus } from '@/types';
import { TaskCard } from './task-card';
import {
  DndContext,
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  useDroppable,
  DragOverlay,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface KanbanBoardProps {
  tasks: TaskDto[];
  onEdit: (task: TaskDto) => void;
  onDelete: (taskId: string) => void;
  onTasksChange: (tasks: TaskDto[]) => void;
  onReload?: () => void;
}

interface KanbanColumnProps {
  status: TaskStatus;
  tasks: TaskDto[];
  onEdit: (task: TaskDto) => void;
  onDelete: (taskId: string) => void;
}

const statusConfig: Record<TaskStatus, { label: string; color: string }> = {
  [TaskStatus.TODO]: { label: 'To Do', color: 'bg-gray-500' },
  [TaskStatus.IN_PROGRESS]: { label: 'In Progress', color: 'bg-blue-500' },
  [TaskStatus.DONE]: { label: 'Done', color: 'bg-green-500' },
};

function SortableTaskCard({
  task,
  onEdit,
  onDelete,
}: {
  task: TaskDto;
  onEdit: (task: TaskDto) => void;
  onDelete: (taskId: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    cursor: isDragging ? 'grabbing' : 'grab',
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className="touch-none w-full"
    >
      <div className="w-full">
        <TaskCard task={task} onEdit={onEdit} onDelete={onDelete} />
      </div>
    </div>
  );
}

function KanbanColumn({ status, tasks, onEdit, onDelete }: KanbanColumnProps) {
  const config = statusConfig[status];
  const taskIds = useMemo(() => tasks.map((t) => t.id), [tasks]);
  const { setNodeRef, isOver } = useDroppable({
    id: status,
  });

  return (
    <div
      ref={setNodeRef}
      className={`flex flex-col h-full min-h-[600px] transition-colors ${
        isOver ? 'bg-muted/50 rounded-lg' : ''
      }`}
    >
      <Card className="flex-1 flex flex-col">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <div className={`w-3 h-3 rounded-full ${config.color}`} />
            <CardTitle className="text-lg font-semibold">{config.label}</CardTitle>
            <span className="ml-auto text-sm text-muted-foreground bg-muted px-2 py-1 rounded-full">
              {tasks.length}
            </span>
          </div>
        </CardHeader>
        <CardContent className="flex-1 overflow-y-auto p-4">
          <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
            <div className="space-y-3 min-h-[100px]">
              {tasks.length === 0 ? (
                <div className="text-center py-8 text-sm text-muted-foreground border-2 border-dashed rounded-lg border-muted">
                  Drop tasks here
                </div>
              ) : (
                tasks.map((task) => (
                  <SortableTaskCard
                    key={task.id}
                    task={task}
                    onEdit={onEdit}
                    onDelete={onDelete}
                  />
                ))
              )}
            </div>
          </SortableContext>
        </CardContent>
      </Card>
    </div>
  );
}

export function KanbanBoard({ tasks, onEdit, onDelete, onTasksChange, onReload }: KanbanBoardProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 3,
      },
    })
  );

  const tasksByStatus = useMemo(() => {
    const grouped: Record<TaskStatus, TaskDto[]> = {
      [TaskStatus.TODO]: [],
      [TaskStatus.IN_PROGRESS]: [],
      [TaskStatus.DONE]: [],
    };

    tasks.forEach((task) => {
      grouped[task.status].push(task);
    });

    // Sort each group by position
    Object.keys(grouped).forEach((status) => {
      grouped[status as TaskStatus].sort((a, b) => a.position - b.position);
    });

    return grouped;
  }, [tasks]);

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string);
  };

  const handleDragOver = (event: DragOverEvent) => {
    // This helps with visual feedback during drag
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);

    if (!over) return;

    const activeTask = tasks.find((t) => t.id === active.id);
    if (!activeTask) return;

    const overId = over.id as string;

    // Check if dropping on a column (status change)
    const isStatusColumn = Object.values(TaskStatus).includes(overId as TaskStatus);
    
    if (isStatusColumn) {
      // Status change - dropping on column
      const newStatus = overId as TaskStatus;
      if (activeTask.status === newStatus) return; // No change needed

      // Optimistic update
      const updatedTasks = tasks.map((t) =>
        t.id === active.id ? { ...t, status: newStatus } : t
      );
      onTasksChange(updatedTasks);

      try {
        await api.updateTask(active.id, { status: newStatus });
        toast.success('Task moved!');
        onReload?.();
      } catch (error) {
        // Revert on error
        onTasksChange(tasks);
        toast.error('Failed to move task');
      }
      return;
    }

    // Check if dropping on another task (reorder or status change + reorder)
    const overTask = tasks.find((t) => t.id === overId);
    if (!overTask) return;

    // If same status, just reorder
    if (activeTask.status === overTask.status) {
      const statusTasks = tasksByStatus[activeTask.status];
      const oldIndex = statusTasks.findIndex((t) => t.id === active.id);
      const newIndex = statusTasks.findIndex((t) => t.id === overId);

      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return;

      // Optimistic update
      const reordered = [...statusTasks];
      const [moved] = reordered.splice(oldIndex, 1);
      reordered.splice(newIndex, 0, moved);

      const updatedTasks = tasks.map((t) => {
        if (t.status === activeTask.status) {
          const newIndexInGroup = reordered.findIndex((rt) => rt.id === t.id);
          return { ...t, position: newIndexInGroup };
        }
        return t;
      });
      onTasksChange(updatedTasks);

      try {
        const targetTask = statusTasks[newIndex];
        const position = oldIndex < newIndex ? 'after' : 'before';
        await api.reorderTask({
          taskId: active.id,
          targetTaskId: targetTask.id,
          position,
        });
        onReload?.();
      } catch (error) {
        onTasksChange(tasks);
        toast.error('Failed to reorder task');
      }
    } else {
      // Different status - change status and reorder
      const newStatus = overTask.status;
      
      // Optimistic update
      const updatedTasks = tasks.map((t) => {
        if (t.id === active.id) {
          return { ...t, status: newStatus };
        }
        return t;
      });
      onTasksChange(updatedTasks);

      try {
        // Update status first
        await api.updateTask(active.id, { status: newStatus });
        
        // Then reorder within new status
        const newStatusTasks = tasksByStatus[newStatus];
        if (newStatusTasks.length > 0) {
          const targetTask = newStatusTasks.find((t) => t.id === overId) || newStatusTasks[0];
          await api.reorderTask({
            taskId: active.id,
            targetTaskId: targetTask.id,
            position: 'before',
          });
        }
        
        toast.success('Task moved!');
        onReload?.();
      } catch (error) {
        onTasksChange(tasks);
        toast.error('Failed to move task');
      }
    }
  };

  const activeTask = activeId ? tasks.find((t) => t.id === activeId) : null;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {Object.values(TaskStatus).map((status) => (
          <div
            key={status}
            data-status={status}
            className="min-h-[600px]"
          >
            <KanbanColumn
              status={status}
              tasks={tasksByStatus[status]}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          </div>
        ))}
      </div>
      <DragOverlay>
        {activeTask ? (
          <div className="opacity-90 rotate-2">
            <TaskCard task={activeTask} onEdit={onEdit} onDelete={onDelete} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

