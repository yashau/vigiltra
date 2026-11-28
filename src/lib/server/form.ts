/** Reads a text field from a form submission. Missing fields and file uploads read as ''. */
export function field(form: FormData, key: string): string {
	const value = form.get(key);
	return typeof value === 'string' ? value : '';
}
