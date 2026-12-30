import {
	createRouter,
	defineRoutes,
	type RouterHistory,
} from "@solidjs/router";
import NotFoundPage from "./pages/NotFoundPage";
import TasksPage from "./pages/TasksPage";

const routes = defineRoutes([
	{ path: "/", component: TasksPage },
	{ path: "/tasks", component: TasksPage },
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
