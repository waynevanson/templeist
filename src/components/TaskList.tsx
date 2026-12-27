import { For } from "solid-js";
import { deriveAvailability, type TaskActionType } from "../domain/tasks";
import type { Task, TaskStatus } from "../domain/types";
import { appPaths } from "../lib/paths";

const STATUS_LABEL: Record<TaskStatus, string> = {
	todo: "To do",
	in_progress: "In progress",
	done: "Done",
	skipped: "Skipped",
};

export interface TaskListProps {
	tasks: Task[];
	allTasks: Task[];
	onAction: (taskId: string, type: TaskActionType) => void;
}

export default function TaskList(props: TaskListProps) {
	const availability = () => deriveAvailability(props.allTasks);

	return (
		<ul class="space-y-2">
			<For each={props.tasks}>
				{(task) => {
					const isTodo = () => task.status === "todo";
					const isActive = () => task.status === "in_progress";
					const ready = () => availability()[task.id] === "ready";
					const canAct = () => (isTodo() ? ready() : isActive());
					const label = () =>
						task.status === "todo"
							? ready()
								? "Ready"
								: "Locked"
							: STATUS_LABEL[task.status];
					return (
						<li class="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
							<div class="flex flex-wrap items-center justify-between gap-2">
								<div>
									<a
										class="font-medium underline"
										href={appPaths.task(task.id)}
									>
										{task.title}
									</a>
									<span class="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
										{label()}
									</span>
								</div>
								<div class="flex gap-1">
									<button
										type="button"
										class="rounded-md border border-slate-300 px-2 py-1 text-xs disabled:opacity-40 dark:border-slate-600"
										disabled={!isTodo() || !ready()}
										onClick={() => props.onAction(task.id, "start")}
									>
										Start
									</button>
									<button
										type="button"
										class="rounded-md border border-slate-300 px-2 py-1 text-xs disabled:opacity-40 dark:border-slate-600"
										disabled={!isActive()}
										onClick={() => props.onAction(task.id, "pause")}
									>
										Pause
									</button>
									<button
										type="button"
										class="rounded-md border border-slate-300 px-2 py-1 text-xs disabled:opacity-40 dark:border-slate-600"
										disabled={!canAct()}
										onClick={() => props.onAction(task.id, "complete")}
									>
										Complete
									</button>
									<button
										type="button"
										class="rounded-md border border-slate-300 px-2 py-1 text-xs disabled:opacity-40 dark:border-slate-600"
										disabled={!canAct()}
										onClick={() => props.onAction(task.id, "skip")}
									>
										Skip
									</button>
								</div>
							</div>
						</li>
					);
				}}
			</For>
		</ul>
	);
}
