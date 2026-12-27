import AppShell from "./components/AppShell";
import { AppRouter } from "./router";
import { AppStateProvider } from "./state/app-state";

export default function App() {
	return (
		<AppStateProvider>
			<AppRouter>{(props) => <AppShell>{props.children}</AppShell>}</AppRouter>
		</AppStateProvider>
	);
}
