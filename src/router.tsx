import {
	createRouter,
	defineRoutes,
	type RouterHistory,
	useParams,
} from "@solidjs/router";
import DashboardPage from "./pages/DashboardPage";
import NotFoundPage from "./pages/NotFoundPage";
import RunDetailPage from "./pages/RunDetailPage";
import RunsPage from "./pages/RunsPage";
import SettingsPage from "./pages/SettingsPage";
import TaskDetailPage from "./pages/TaskDetailPage";
import TasksPage from "./pages/TasksPage";
import TemplateEditorPage from "./pages/TemplateEditorPage";
import TemplatesPage from "./pages/TemplatesPage";

function TaskRoute() {
	const params = useParams();
	return <TaskDetailPage taskId={params.id as string} />;
}

function TemplateRoute() {
	const params = useParams();
	return <TemplateEditorPage templateId={params.id as string} />;
}

function RunRoute() {
	const params = useParams();
	return <RunDetailPage runId={params.id as string} />;
}

const routes = defineRoutes([
	{ path: "/", component: DashboardPage },
	{ path: "/tasks", component: TasksPage },
	{ path: "/tasks/:id", component: TaskRoute },
	{ path: "/templates", component: TemplatesPage },
	{ path: "/templates/:id", component: TemplateRoute },
	{ path: "/runs", component: RunsPage },
	{ path: "/runs/:id", component: RunRoute },
	{ path: "/settings", component: SettingsPage },
	{ path: "*", component: NotFoundPage },
]);

export function createAppRouter(history?: RouterHistory) {
	return createRouter({
		routes,
		base: import.meta.env.BASE_URL,
		...(history ? { history } : {}),
	});
}

export const AppRouter = createAppRouter();
