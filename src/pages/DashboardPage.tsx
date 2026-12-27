import { isTerminalStatus } from "../domain/tasks";
import { appPaths } from "../lib/paths";
import { useAppState } from "../state/app-state";

function Stat(props: { label: string; value: number }) {
	return (
		<div class="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
			<p class="text-sm text-slate-500 dark:text-slate-400">{props.label}</p>
			<p class="text-2xl font-semibold">{props.value}</p>
		</div>
	);
}

export default function DashboardPage() {
	const app = useAppState();
	const activeTasks = () =>
		app.state().tasks.filter((task) => !isTerminalStatus(task.status)).length;
	const resolvedTasks = () =>
		app.state().tasks.filter((task) => isTerminalStatus(task.status)).length;

	return (
		<section class="space-y-6">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<h1 class="text-2xl font-semibold">Dashboard</h1>
				<a
					class="rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium text-white"
					href={appPaths.tasks()}
				>
					Add a task
				</a>
			</div>
			<div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
				<Stat label="Active tasks" value={activeTasks()} />
				<Stat label="Resolved tasks" value={resolvedTasks()} />
				<Stat label="Total tasks" value={app.state().tasks.length} />
			</div>
			<div class="flex flex-wrap gap-4 text-sm">
				<a class="underline" href={appPaths.tasks()}>
					Open tasks
				</a>
				<a class="underline" href={appPaths.settings()}>
					Open settings
				</a>
			</div>
		</section>
	);
}
