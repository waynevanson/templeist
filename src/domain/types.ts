export type Id = string;
export type IsoDateTime = string;
export type IsoDate = string;

export type ItemStatus = "todo" | "in_progress" | "done" | "skipped";
export type TaskStatus = "todo" | "in_progress" | "done";
export type ThemePreference = "light" | "dark" | "system";
export type RunStatus = "active" | "completed";

export interface Project {
	id: Id;
	name: string;
	createdAt: IsoDateTime;
}

export interface ChecklistItem {
	id: Id;
	title: string;
	description: string;
	dependsOn: Id[];
	status: ItemStatus;
	notes: string;
	startedAt?: IsoDateTime;
	completedAt?: IsoDateTime;
}

export type TemplateItem = Pick<
	ChecklistItem,
	"id" | "title" | "description" | "dependsOn"
>;

export interface Checklist {
	templateId: Id;
	templateName: string;
	frozen: boolean;
	items: ChecklistItem[];
}

export interface ChecklistTemplate {
	id: Id;
	name: string;
	description: string;
	projectId?: Id;
	items: TemplateItem[];
	createdAt: IsoDateTime;
	updatedAt: IsoDateTime;
}

export interface Task {
	id: Id;
	title: string;
	description: string;
	status: TaskStatus;
	projectId?: Id;
	tags: string[];
	dueDate?: IsoDate;
	estimateMinutes?: number;
	notes: string;
	checklist?: Checklist;
	createdAt: IsoDateTime;
	updatedAt: IsoDateTime;
	completedAt?: IsoDateTime;
}

export interface ChecklistRun {
	id: Id;
	name: string;
	projectId?: Id;
	tags: string[];
	dueDate?: IsoDate;
	checklist: Checklist;
	createdAt: IsoDateTime;
}

export interface Preferences {
	theme: ThemePreference;
}

export interface AppData {
	projects: Project[];
	templates: ChecklistTemplate[];
	tasks: Task[];
	runs: ChecklistRun[];
	preferences: Preferences;
}

export interface MutationContext {
	now: IsoDateTime;
	nowDate: Date;
	nextId: () => Id;
}
