import { createEffect, createSignal, Show } from "solid-js";

const TITLE_BUTTON_CLASS =
	"cursor-text appearance-none bg-transparent text-left text-inherit outline-none transition-colors hover:bg-slate-100 active:bg-slate-200 focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-solid focus-visible:outline-slate-900 dark:hover:bg-slate-800 dark:active:bg-slate-700 dark:focus-visible:outline-sky-300";
const TITLE_INPUT_CLASS =
	"m-0 cursor-text appearance-none bg-transparent text-left text-inherit focus:outline-2 focus:-outline-offset-1 focus:outline-solid focus:outline-slate-900 dark:focus:outline-sky-300";

export interface EditableTaskTitleProps {
	title: string;
	onTitleChange: (title: string) => void;
	class?: string;
	disabled?: boolean;
	truncate?: boolean;
}

export default function EditableTaskTitle(props: EditableTaskTitleProps) {
	const [editing, setEditing] = createSignal(false);
	const [draft, setDraft] = createSignal("");
	let titleButtonEl: HTMLButtonElement | undefined;
	let inputEl: HTMLInputElement | undefined;
	let restoreFocus = false;

	createEffect(
		() => editing(),
		(isEditing) => {
			if (isEditing) {
				inputEl!.focus();
				inputEl!.select();
				return;
			}
			if (!restoreFocus) return;
			restoreFocus = false;
			titleButtonEl!.focus();
		},
	);

	const startEditing = () => {
		restoreFocus = false;
		setDraft(props.title);
		setEditing(true);
	};

	const commit = () => {
		const nextTitle = draft().trim();
		setEditing(false);
		if (nextTitle !== "" && nextTitle !== props.title) {
			props.onTitleChange(nextTitle);
		}
	};

	const cancel = () => {
		restoreFocus = true;
		setDraft(props.title);
		setEditing(false);
	};

	return (
		<Show
			when={editing()}
			fallback={
				<button
					type="button"
					ref={(element) => {
						titleButtonEl = element;
					}}
					class={[
						props.class,
						TITLE_BUTTON_CLASS,
						{ "pointer-events-none opacity-40": props.disabled },
					]}
					onClick={startEditing}
					onKeyDown={(event) => {
						if (event.key === "Enter") {
							event.preventDefault();
							startEditing();
						}
					}}
				>
					<span
						class={["min-w-0 flex-1 font-medium", { truncate: props.truncate }]}
					>
						{props.title}
					</span>
				</button>
			}
		>
			<input
				ref={(element) => {
					inputEl = element;
				}}
				class={[
					props.class,
					TITLE_INPUT_CLASS,
					{ "pointer-events-none opacity-40": props.disabled },
				]}
				aria-label="Task title"
				value={draft()}
				onInput={(event) => setDraft(event.currentTarget.value)}
				onBlur={commit}
				onKeyDown={(event) => {
					if (event.key === "Enter") {
						event.preventDefault();
						restoreFocus = true;
						event.currentTarget.blur();
					} else if (event.key === "Escape") {
						event.preventDefault();
						cancel();
					}
				}}
			/>
		</Show>
	);
}
