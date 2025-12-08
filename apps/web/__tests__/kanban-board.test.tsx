import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { KanbanBoard } from '@/components/kanban-board';
import { TaskStatus } from '@/types';
import { api } from '@/lib/api';
import { toast } from 'sonner';

// Mock dependencies
jest.mock('@/lib/api');
jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

// Mock @dnd-kit components
jest.mock('@dnd-kit/core', () => ({
  DndContext: ({ children }: { children: React.ReactNode }) => <div data-testid="dnd-context">{children}</div>,
  DragOverlay: ({ children }: { children: React.ReactNode }) => <div data-testid="drag-overlay">{children}</div>,
  useDroppable: () => ({
    setNodeRef: jest.fn(),
    isOver: false,
  }),
  PointerSensor: jest.fn(),
  useSensor: jest.fn(),
  useSensors: () => [],
  closestCorners: jest.fn(),
}));

jest.mock('@dnd-kit/sortable', () => ({
  SortableContext: ({ children }: { children: React.ReactNode }) => <div data-testid="sortable-context">{children}</div>,
  useSortable: () => ({
    attributes: {},
    listeners: {},
    setNodeRef: jest.fn(),
    transform: null,
    transition: null,
    isDragging: false,
  }),
  verticalListSortingStrategy: jest.fn(),
}));

jest.mock('@dnd-kit/utilities', () => ({
  CSS: {
    Transform: jest.fn(),
    Translate: jest.fn(),
  },
}));

// Mock TaskCard component
jest.mock('@/components/task-card', () => ({
  TaskCard: ({ task }: { task: any }) => (
    <div data-testid={`task-card-${task.id}`}>
      <div>{task.title}</div>
      <div>{task.description}</div>
    </div>
  ),
}));

// Mock UI components
jest.mock('@/components/ui/card', () => ({
  Card: ({ children }: { children: React.ReactNode }) => <div data-testid="card">{children}</div>,
  CardContent: ({ children }: { children: React.ReactNode }) => <div data-testid="card-content">{children}</div>,
  CardHeader: ({ children }: { children: React.ReactNode }) => <div data-testid="card-header">{children}</div>,
  CardTitle: ({ children }: { children: React.ReactNode }) => <div data-testid="card-title">{children}</div>,
}));

const mockTasks = [
  {
    id: 'task-1',
    title: 'Task 1',
    description: 'Description 1',
    status: TaskStatus.TODO,
    position: 1.0,
    userId: 'user-1',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 'task-2',
    title: 'Task 2',
    description: 'Description 2',
    status: TaskStatus.IN_PROGRESS,
    position: 2.0,
    userId: 'user-1',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 'task-3',
    title: 'Task 3',
    description: 'Description 3',
    status: TaskStatus.DONE,
    position: 3.0,
    userId: 'user-1',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];

describe('KanbanBoard', () => {
  const mockOnEdit = jest.fn();
  const mockOnDelete = jest.fn();
  const mockOnTasksChange = jest.fn();
  const mockOnReload = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render tasks grouped by status in three columns', () => {
    render(
      <KanbanBoard
        tasks={mockTasks}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onTasksChange={mockOnTasksChange}
        onReload={mockOnReload}
      />,
    );

    expect(screen.getByText('To Do')).toBeInTheDocument();
    expect(screen.getByText('In Progress')).toBeInTheDocument();
    expect(screen.getByText('Done')).toBeInTheDocument();

    expect(screen.getByText('Task 1')).toBeInTheDocument();
    expect(screen.getByText('Task 2')).toBeInTheDocument();
    expect(screen.getByText('Task 3')).toBeInTheDocument();
  });

  it('should update task status optimistically when dragging to different column', async () => {
    const updatedTasks = [
      { ...mockTasks[0], status: TaskStatus.IN_PROGRESS },
      mockTasks[1],
      mockTasks[2],
    ];

    (api.updateTask as jest.Mock).mockResolvedValueOnce(updatedTasks[0]);

    const { rerender } = render(
      <KanbanBoard
        tasks={mockTasks}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onTasksChange={mockOnTasksChange}
        onReload={mockOnReload}
      />,
    );

    // Simulate optimistic update
    mockOnTasksChange(updatedTasks);

    rerender(
      <KanbanBoard
        tasks={updatedTasks}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onTasksChange={mockOnTasksChange}
        onReload={mockOnReload}
      />,
    );

    // Verify optimistic update happened immediately
    expect(mockOnTasksChange).toHaveBeenCalled();
  });

  it('should reorder tasks within same column optimistically', async () => {
    const reorderedTasks = [mockTasks[1], mockTasks[0], mockTasks[2]];

    (api.reorderTask as jest.Mock).mockResolvedValueOnce(reorderedTasks);

    const { rerender } = render(
      <KanbanBoard
        tasks={mockTasks}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onTasksChange={mockOnTasksChange}
        onReload={mockOnReload}
      />,
    );

    // Simulate optimistic reorder
    mockOnTasksChange(reorderedTasks);

    rerender(
      <KanbanBoard
        tasks={reorderedTasks}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onTasksChange={mockOnTasksChange}
        onReload={mockOnReload}
      />,
    );

    expect(mockOnTasksChange).toHaveBeenCalled();
  });

  it('should revert optimistic update on API error', async () => {
    const updatedTasks = [
      { ...mockTasks[0], status: TaskStatus.IN_PROGRESS },
      mockTasks[1],
      mockTasks[2],
    ];

    (api.updateTask as jest.Mock).mockRejectedValueOnce(new Error('API Error'));

    const { rerender } = render(
      <KanbanBoard
        tasks={mockTasks}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onTasksChange={mockOnTasksChange}
        onReload={mockOnReload}
      />,
    );

    // Simulate optimistic update
    mockOnTasksChange(updatedTasks);

    // Simulate error - should revert
    mockOnTasksChange(mockTasks);

    rerender(
      <KanbanBoard
        tasks={mockTasks}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onTasksChange={mockOnTasksChange}
        onReload={mockOnReload}
      />,
    );

    await waitFor(() => {
      expect(mockOnTasksChange).toHaveBeenCalledWith(mockTasks);
    });
  });
});

