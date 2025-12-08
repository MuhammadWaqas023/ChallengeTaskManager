'use client';

import { TaskDto } from '@/types';
import { TaskCard } from './task-card';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import { api } from '@/lib/api';
import { toast } from 'sonner';

interface TaskListProps {
  tasks: TaskDto[];
  onEdit: (task: TaskDto) => void;
  onDelete: (taskId: string) => void;
  onReorder: (tasks: TaskDto[]) => void;
}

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
  };

  return (
    <div ref={setNodeRef} style={style} className="flex items-start gap-2">
      <div
        {...attributes}
        {...listeners}
        className="mt-4 cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground"
      >
        <GripVertical className="h-5 w-5" />
      </div>
      <div className="flex-1">
        <TaskCard task={task} onEdit={onEdit} onDelete={onDelete} />
      </div>
    </div>
  );
}

export function TaskList({ tasks, onEdit, onDelete, onReorder }: TaskListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;

    if (!over || active.id === over.id) {
      return;
    }

    const oldIndex = tasks.findIndex((task) => task.id === active.id);
    const newIndex = tasks.findIndex((task) => task.id === over.id);

    if (oldIndex === -1 || newIndex === -1) {
      return;
    }

    // Optimistic update: immediately update UI
    const reorderedTasks = arrayMove(tasks, oldIndex, newIndex);
    onReorder(reorderedTasks);

    // Send reorder request to backend
    try {
      const targetTask = tasks[newIndex];
      const position = oldIndex < newIndex ? 'after' : 'before';
      await api.reorderTask({
        taskId: active.id as string,
        targetTaskId: targetTask.id,
        position,
      });
    } catch (error) {
      // Revert on error
      onReorder(tasks);
      toast.error('Failed to reorder task. Please try again.');
    }
  };

  if (tasks.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground text-lg">No tasks yet. Create your first task!</p>
      </div>
    );
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div className="space-y-4">
          {tasks.map((task) => (
            <SortableTaskCard key={task.id} task={task} onEdit={onEdit} onDelete={onDelete} />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}

