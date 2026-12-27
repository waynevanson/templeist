import { For, Show } from "solid-js";
import { dependenciesDone } from "../domain/tasks";
import type { Task, TaskStatus } from "../domain/types";

const STATUS_BUTTONS: Array<{ status: TaskStatus; label: string }> = [
	{ status: "todo", label: "Ready" },
	{ status: "in_progress", label: "Started" },
	{ status: "done", label: "Completed" },
];

const STATUS_BUTTON_CLASS =
	"inline-flex aspect-square h-9 w-9 items-center justify-center transition-colors focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900 disabled:cursor-not-allowed disabled:opacity-40 dark:focus-visible:ring-sky-300";
const STATUS_BUTTON_ACTIVE_CLASS =
	"bg-sky-600 text-white enabled:hover:bg-sky-700 enabled:active:bg-sky-800";
const STATUS_BUTTON_IDLE_CLASS =
	"enabled:hover:bg-slate-100 enabled:active:bg-slate-200 dark:enabled:hover:bg-slate-800 dark:enabled:active:bg-slate-700";

export function StatusIcon(props: { status: TaskStatus }) {
	return (
		<svg class="h-4 w-4" viewBox="0 0 16 16" fill="none" aria-hidden="true">
			<circle cx="8" cy="8" r="5.75" stroke="currentColor" stroke-width="1.5" />
			<Show when={props.status === "in_progress"}>
				<path d="M8 2.25a5.75 5.75 0 0 1 0 11.5z" fill="currentColor" />
			</Show>
			<Show when={props.status === "done"}>
				<path
					d="M5.5 8.25l1.75 1.75 3.5-3.75"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>
			</Show>
		</svg>
	);
}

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
							aria-label={option.label}
							aria-pressed={active() ? "true" : "false"}
							disabled={disabled()}
							title={option.label}
							onClick={() => props.onStatusChange(option.status)}
						>
							<StatusIcon status={option.status} />
						</button>
					);
				}}
			</For>
		</div>
	);
}
