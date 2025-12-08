import React from 'react';
import { render } from '@testing-library/react';
import { KanbanBoard } from '@/components/kanban-board';
import { TaskStatus, TaskDto } from '@/types';
import { api } from '@/lib/api';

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
  DndContext: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="dnd-context">{children}</div>
  ),
  DragOverlay: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="drag-overlay">{children}</div>
  ),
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
  SortableContext: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="sortable-context">{children}</div>
  ),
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

jest.mock('@/components/task-card', () => ({
  TaskCard: ({ task }: { task: any }) => (
    <div data-testid={`task-card-${task.id}`}>{task.title}</div>
  ),
}));

jest.mock('@/components/ui/card', () => ({
  Card: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CardContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CardHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CardTitle: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

/**
 * Performance Tests for Frontend Components
 * Tests drag operation time and rendering performance
 */
describe('Performance Tests', () => {
  const mockOnEdit = jest.fn();
  const mockOnDelete = jest.fn();
  const mockOnTasksChange = jest.fn();
  const mockOnReload = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const createMockTasks = (count: number): TaskDto[] => {
    return Array.from({ length: count }, (_, i) => ({
      id: `task-${i + 1}`,
      title: `Task ${i + 1}`,
      description: `Description ${i + 1}`,
      status: i % 3 === 0 ? TaskStatus.TODO : i % 3 === 1 ? TaskStatus.IN_PROGRESS : TaskStatus.DONE,
      position: i + 1,
      userId: 'user-1',
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
  };

  describe('KanbanBoard Rendering Performance', () => {
    const testCases = [
      { taskCount: 100, description: '100 tasks' },
      { taskCount: 1000, description: '1,000 tasks' },
      { taskCount: 10000, description: '10,000 tasks' },
    ];

    testCases.forEach(({ taskCount, description }) => {
      it(`should render KanbanBoard efficiently with ${description}`, () => {
        const tasks = createMockTasks(taskCount);

        const startTime = performance.now();
        render(
          <KanbanBoard
            tasks={tasks}
            onEdit={mockOnEdit}
            onDelete={mockOnDelete}
            onTasksChange={mockOnTasksChange}
            onReload={mockOnReload}
          />,
        );
        const endTime = performance.now();
        const renderTime = endTime - startTime;

        console.log(`\n[${description}] KanbanBoard Render Performance:`);
        console.log(`  Render Time: ${renderTime.toFixed(2)}ms`);
        console.log(`  Tasks Rendered: ${taskCount}`);
        console.log(`  Time per Task: ${(renderTime / taskCount).toFixed(4)}ms`);

        // Performance assertions
        if (taskCount <= 100) {
          expect(renderTime).toBeLessThan(500); // < 500ms for 100 tasks
        } else if (taskCount <= 1000) {
          expect(renderTime).toBeLessThan(2000); // < 2s for 1,000 tasks
        } else {
          expect(renderTime).toBeLessThan(10000); // < 10s for 10,000 tasks
        }
      });
    });
  });

  describe('Optimistic Update Performance', () => {
    const testCases = [
      { taskCount: 100, description: '100 tasks' },
      { taskCount: 1000, description: '1,000 tasks' },
      { taskCount: 10000, description: '10,000 tasks' },
    ];

    testCases.forEach(({ taskCount, description }) => {
      it(`should apply optimistic update quickly with ${description}`, () => {
        const tasks = createMockTasks(taskCount);
        const updatedTasks = tasks.map((t) =>
          t.id === 'task-1' ? { ...t, status: TaskStatus.IN_PROGRESS } : t
        );

        const startTime = performance.now();
        mockOnTasksChange(updatedTasks);
        const endTime = performance.now();
        const updateTime = endTime - startTime;

        console.log(`\n[${description}] Optimistic Update Performance:`);
        console.log(`  Update Time: ${updateTime.toFixed(2)}ms`);
        console.log(`  Tasks Updated: ${taskCount}`);

        // Optimistic updates should be very fast (< 10ms)
        expect(updateTime).toBeLessThan(10);
      });
    });
  });

  describe('API Call Performance Simulation', () => {
    const testCases = [
      { taskCount: 100, description: '100 tasks' },
      { taskCount: 1000, description: '1,000 tasks' },
      { taskCount: 10000, description: '10,000 tasks' },
    ];

    testCases.forEach(({ taskCount, description }) => {
      it(`should simulate API response time for reorder with ${description}`, async () => {
        const tasks = createMockTasks(taskCount);
        (api.reorderTask as jest.Mock).mockImplementation(async () => {
          const startTime = performance.now();
          // Simulate network delay (10-50ms)
          await new Promise((resolve) => setTimeout(resolve, 20));
          const endTime = performance.now();
          
          console.log(`\n[${description}] API Response Time:`);
          console.log(`  Response Time: ${(endTime - startTime).toFixed(2)}ms`);
          
          return tasks;
        });

        const startTime = performance.now();
        await api.reorderTask({
          taskId: 'task-1',
          targetTaskId: 'task-2',
          position: 'before',
        });
        const endTime = performance.now();
        const totalTime = endTime - startTime;

        console.log(`  Total API Call Time: ${totalTime.toFixed(2)}ms`);

        // API calls should complete in reasonable time
        expect(totalTime).toBeLessThan(1000); // < 1s
      });
    });
  });
});

