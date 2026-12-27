export type Id = string;
export type IsoDateTime = string;

export type TaskStatus = "todo" | "done";
export type ThemePreference = "light" | "dark" | "system";

export interface Task {
	id: Id;
	title: string;
	notes: string;
	status: TaskStatus;
	dependsOn: Id[];
	completedAt?: IsoDateTime;
	createdAt: IsoDateTime;
	updatedAt: IsoDateTime;
}

export interface Preferences {
	theme: ThemePreference;
	graphView: boolean;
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
