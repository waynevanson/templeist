import {
	type CollisionDetector,
	CollisionPriority,
	CollisionType,
} from "@dnd-kit/abstract";
import type { DragEndEvent } from "@dnd-kit/dom";

export const pointerCollisionDetection: CollisionDetector = ({
	dragOperation,
	droppable,
}) => {
	const shape = droppable.shape;
	if (!shape || !shape.containsPoint(dragOperation.position.current)) {
		return null;
	}
	return {
		id: droppable.id,
		priority: CollisionPriority.High,
		type: CollisionType.PointerIntersection,
		value: 1,
	};
};

export function reorderOnDragEnd(
	event: DragEndEvent,
	onReorder: (taskId: string, targetId: string) => void,
): void {
	if (event.canceled) return;
	const { source, target } = event.operation;
	if (target && source!.id !== target.id) {
		onReorder(String(source!.id), String(target.id));
	}
}
