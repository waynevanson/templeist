import { appPaths } from "../lib/paths";

export default function NotFoundPage() {
	return (
		<section class="space-y-3">
			<h1 class="text-2xl font-semibold">Page not found</h1>
			<p>
				<a class="underline" href={appPaths.home()}>
					Go to the dashboard
				</a>
			</p>
		</section>
	);
}
