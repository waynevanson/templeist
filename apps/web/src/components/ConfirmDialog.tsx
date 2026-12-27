export interface ConfirmDialogProps {
	title: string;
	message: string;
	confirmLabel: string;
	onConfirm: () => void;
	onCancel: () => void;
}

export default function ConfirmDialog(props: ConfirmDialogProps) {
	return (
		<div
			class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
			role="presentation"
			onClick={props.onCancel}
		>
			<div
				role="dialog"
				aria-modal="true"
				aria-label={props.title}
				class="w-full max-w-md rounded-xl bg-white p-5 shadow-xl dark:bg-slate-900"
				onClick={(event) => event.stopPropagation()}
			>
				<h2 class="text-lg font-semibold">{props.title}</h2>
				<p class="mt-2 text-sm text-slate-600 dark:text-slate-300">
					{props.message}
				</p>
				<div class="mt-5 flex justify-end gap-2">
					<button
						type="button"
						class="rounded-md border border-slate-300 px-3 py-1.5 text-sm transition-colors hover:bg-slate-100 active:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-slate-600 dark:hover:bg-slate-800 dark:active:bg-slate-700"
						onClick={props.onCancel}
					>
						Cancel
					</button>
					<button
						type="button"
						class="rounded-md bg-rose-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-rose-700 active:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2"
						onClick={props.onConfirm}
					>
						{props.confirmLabel}
					</button>
				</div>
			</div>
		</div>
	);
}
