export type Id = string;
export type IsoDateTime = string;

export type TaskStatus = "todo" | "in_progress" | "done" | "skipped";
export type ThemePreference = "light" | "dark" | "system";

export interface Task {
	id: Id;
	title: string;
	notes: string;
	status: TaskStatus;
	parentId?: Id;
	dependsOn: Id[];
	startedAt?: IsoDateTime;
	completedAt?: IsoDateTime;
	createdAt: IsoDateTime;
	updatedAt: IsoDateTime;
}

export interface Preferences {
	theme: ThemePreference;
}

export interface AppData {
	tasks: Task[];
	preferences: Preferences;
}

export interface MutationContext {
	now: IsoDateTime;
	nowDate: Date;
	nextId: () => Id;
}
