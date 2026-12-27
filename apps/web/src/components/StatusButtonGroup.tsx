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
		<div
			role="group"
			aria-label="Status"
			class="inline-flex divide-x divide-slate-300 overflow-hidden rounded-md border border-slate-300 dark:divide-slate-600 dark:border-slate-600"
		>
			<For each={STATUS_BUTTONS}>
				{(option) => {
					const active = () => props.task.status === option.status;
					const disabled = () => !active() && !canSelect(option.status);
					return (
						<button
							type="button"
							class={
								active()
									? "inline-flex items-center justify-center bg-sky-600 px-3 py-3 text-xs text-white transition-colors hover:bg-sky-700 active:bg-sky-800 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900 dark:focus-visible:ring-sky-300"
									: "inline-flex items-center justify-center px-3 py-3 text-xs transition-colors enabled:hover:bg-slate-100 enabled:active:bg-slate-200 disabled:opacity-40 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900 dark:enabled:hover:bg-slate-800 dark:enabled:active:bg-slate-700 dark:focus-visible:ring-sky-300"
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
