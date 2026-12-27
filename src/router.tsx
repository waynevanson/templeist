import {
	createRouter,
	defineRoutes,
	type RouterHistory,
	useParams,
} from "@solidjs/router";
import DashboardPage from "./pages/DashboardPage";
import NotFoundPage from "./pages/NotFoundPage";
import SettingsPage from "./pages/SettingsPage";
import TaskDetailPage from "./pages/TaskDetailPage";
import TasksPage from "./pages/TasksPage";

function TaskRoute() {
	const params = useParams();
	return <TaskDetailPage taskId={params.id as string} />;
}

const routes = defineRoutes([
	{ path: "/", component: DashboardPage },
	{ path: "/tasks", component: TasksPage },
	{ path: "/tasks/:id", component: TaskRoute },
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
