/** Every URL in the app, in one place. Build links from these instead of writing paths by hand. */
export const paths = {
  landing: '/',
  login: '/login',
  notebook: '/app',
  newWord: '/app/new',
  word: (id: string) => `/app/words/${id}`,
  editWord: (id: string) => `/app/words/${id}/edit`,
}
