import { For } from "solid-js";
import { dependenciesDone } from "../domain/tasks";
import type { Task, TaskStatus } from "../domain/types";

const STATUS_BUTTONS: Array<{ status: TaskStatus; label: string }> = [
	{ status: "todo", label: "Ready" },
	{ status: "in_progress", label: "Started" },
	{ status: "done", label: "Completed" },
];

const STATUS_BUTTON_CLASS =
	"inline-flex items-center justify-center px-3 py-3 text-xs transition-colors focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900 disabled:cursor-not-allowed disabled:opacity-40 dark:focus-visible:ring-sky-300";
const STATUS_BUTTON_ACTIVE_CLASS =
	"bg-sky-600 text-white enabled:hover:bg-sky-700 enabled:active:bg-sky-800";
const STATUS_BUTTON_IDLE_CLASS =
	"enabled:hover:bg-slate-100 enabled:active:bg-slate-200 dark:enabled:hover:bg-slate-800 dark:enabled:active:bg-slate-700";

export interface StatusButtonGroupProps {
	task: Task;
	allTasks: Task[];
	disabled?: boolean;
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
			class="inline-flex divide-x divide-slate-300 overflow-hidden dark:divide-slate-600"
		>
			<For each={STATUS_BUTTONS}>
				{(option) => {
					const active = () => props.task.status === option.status;
					const disabled = () =>
						props.disabled === true || (!active() && !canSelect(option.status));
					return (
						<button
							type="button"
							class={[
								STATUS_BUTTON_CLASS,
								{
									[STATUS_BUTTON_ACTIVE_CLASS]: active(),
									[STATUS_BUTTON_IDLE_CLASS]: !active(),
								},
							]}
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
