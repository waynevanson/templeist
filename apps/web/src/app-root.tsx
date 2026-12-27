import { render } from "@solidjs/web";
import App from "./App";

export function mountApp(root: Element) {
	return render(() => <App />, root);
}
