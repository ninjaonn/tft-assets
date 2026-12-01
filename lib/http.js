/** GET a URL and parse JSON; any network or HTTP failure throws with the URL in the message. */
export async function getJson(fetch, url) {
  let response;
  try {
    response = await fetch(url);
  } catch (err) {
    throw new Error(`${url} unreachable: ${err.message}`);
  }
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.json();
}
