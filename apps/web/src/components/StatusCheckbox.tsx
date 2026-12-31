import { createMemo, Show } from "solid-js";
import { dependenciesDone, requiredDependencyCount } from "../domain/tasks";
import type { Task, TaskStatus } from "../domain/types";

const STATUS_CHECKBOX_CLASS =
	"inline-flex items-center justify-center transition-colors focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-solid focus-visible:outline-slate-900 disabled:cursor-not-allowed disabled:opacity-40 dark:focus-visible:outline-sky-300";
const STATUS_CHECKED_CLASS =
	"bg-sky-600 text-white duration-0 enabled:hover:bg-sky-700 enabled:active:bg-sky-800";
const STATUS_UNCHECKED_CLASS =
	"enabled:hover:bg-slate-100 enabled:active:bg-slate-200 dark:enabled:hover:bg-slate-800 dark:enabled:active:bg-slate-700";

export type StatusIconStatus = TaskStatus | "indeterminate";

export function StatusIcon(props: { status: StatusIconStatus }) {
	return (
		<svg class="h-4 w-4" viewBox="0 0 16 16" fill="none" aria-hidden="true">
			<circle cx="8" cy="8" r="5.75" stroke="currentColor" stroke-width="1.5" />
			<Show when={props.status === "done"}>
				<path
					d="M5.5 8.25l1.75 1.75 3.5-3.75"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>
			</Show>
			<Show when={props.status === "indeterminate"}>
				<path
					d="M5.5 8h5"
					stroke="currentColor"
					stroke-width="1.5"
					stroke-linecap="round"
				/>
			</Show>
		</svg>
	);
}

export interface StatusCheckboxProps {
	task: Task;
	allTasks: Task[];
	disabled?: boolean;
	stretch?: boolean;
	class?: string;
	onStatusChange: (status: TaskStatus) => void;
}

export default function StatusCheckbox(props: StatusCheckboxProps) {
	const done = () => props.task.status === "done";
	const requiredDependencies = createMemo(() => {
		if (done()) return 0;
		return requiredDependencyCount(props.allTasks, props.task);
	});
	const disabled = () =>
		props.disabled ||
		(!done() && !dependenciesDone(props.allTasks, props.task));

	return (
		<>
			<Show when={requiredDependencies() > 0}>
				<span
					class="inline-flex items-center justify-center border-l border-slate-300 px-2 text-xs font-medium tabular-nums text-slate-500 dark:border-slate-600 dark:text-slate-400"
					title={
						requiredDependencies() === 1
							? "1 dependency required to be completed"
							: `${requiredDependencies()} dependencies required to be completed`
					}
				>
					{requiredDependencies()}
				</span>
			</Show>
			<button
				type="button"
				role="checkbox"
				class={[
					STATUS_CHECKBOX_CLASS,
					props.stretch ? "aspect-square h-full" : "aspect-square h-9 w-9",
					props.class,
					{
						[STATUS_CHECKED_CLASS]: done(),
						[STATUS_UNCHECKED_CLASS]: !done(),
					},
				]}
				aria-checked={done() ? "true" : "false"}
				aria-label="Done"
				title="Done"
				disabled={disabled()}
				onClick={() => props.onStatusChange(done() ? "todo" : "done")}
			>
				<StatusIcon status={props.task.status} />
			</button>
		</>
	);
}
