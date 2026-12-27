import { For } from "solid-js";
import { dependenciesDone } from "../domain/tasks";
import type { Task, TaskStatus } from "../domain/types";

const STATUS_BUTTONS: Array<{ status: TaskStatus; label: string }> = [
	{ status: "todo", label: "Ready" },
	{ status: "in_progress", label: "Started" },
	{ status: "done", label: "Completed" },
];

export interface StatusButtonGroupProps {
	task: Task;
	allTasks: Task[];
	onStatusChange: (status: TaskStatus) => void;
}

export default function StatusButtonGroup(props: StatusButtonGroupProps) {
	const canSelect = (status: TaskStatus) => {
		if (status === "todo") return true;
		const unlocked = dependenciesDone(props.allTasks, props.task);
		if (status === "in_progress") return unlocked;
		return props.task.status === "in_progress" || unlocked;
	};

	return (
		<div role="group" aria-label="Status" class="inline-flex gap-1">
			<For each={STATUS_BUTTONS}>
				{(option) => {
					const active = () => props.task.status === option.status;
					const disabled = () => !active() && !canSelect(option.status);
					return (
						<button
							type="button"
							class={
								active()
									? "rounded-md bg-sky-600 px-2 py-1 text-xs text-white"
									: "rounded-md border border-slate-300 px-2 py-1 text-xs disabled:opacity-40 dark:border-slate-600"
							}
							aria-pressed={active() ? "true" : "false"}
							disabled={disabled()}
							onClick={() => props.onStatusChange(option.status)}
						>
							{option.label}
						</button>
					);
				}}
			</For>
		</div>
	);
}
