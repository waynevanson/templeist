export type Id = string;
export type IsoDateTime = string;
export type IsoDate = string;

export type SequenceMode = "stages" | "queue" | "dag";
export type ItemStatus = "todo" | "in_progress" | "done" | "skipped";
export type TaskStatus = "todo" | "in_progress" | "done";
export type ThemePreference = "light" | "dark" | "system";
export type RunStatus = "active" | "completed";

export interface Project {
	id: Id;
	name: string;
	createdAt: IsoDateTime;
}

export interface Stage {
	id: Id;
	name: string;
}

export interface ChecklistItem {
	id: Id;
	title: string;
	description: string;
	estimateMinutes?: number;
	stageId?: Id;
	dependsOn: Id[];
	status: ItemStatus;
	notes: string;
	startedAt?: IsoDateTime;
	completedAt?: IsoDateTime;
}

export type TemplateItem = Pick<
	ChecklistItem,
	"id" | "title" | "description" | "estimateMinutes" | "stageId" | "dependsOn"
>;

export interface Checklist {
	templateId: Id;
	templateName: string;
	frozen: boolean;
	sequenceMode: SequenceMode;
	stages: Stage[];
	items: ChecklistItem[];
}

export interface RecurrenceRule {
	frequency: "daily" | "weekly" | "monthly";
	startDate: IsoDate;
	timeOfDay: string;
}

export interface ChecklistTemplate {
	id: Id;
	name: string;
	description: string;
	projectId?: Id;
	tags: string[];
	sequenceMode: SequenceMode;
	stages: Stage[];
	items: TemplateItem[];
	recurrence?: RecurrenceRule;
	lastScheduledOccurrence?: string;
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
	scheduledFor?: IsoDateTime;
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
