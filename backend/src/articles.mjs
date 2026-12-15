export function getProjectId(input) {
  
  const url = new URL(input);

  //trueかfalseか
  const result = url.pathname.match(
    /^\/projects\/(\d+)\/?$/
  );
  //result[1]は作品IDである数字
  const id = Number(result[1]);
  //数字に変換
  Number.isSafeInteger(id)
  
}

export async function loadProject(id) {

    const response = await fetch(
        "https://api.scratch.mit.edu/projects/" + id,
        {
            signal: AbortSignal.timeout(10000),
            redirect: "manual",
            headers: {
                Accept: "application/json"
            }
        }
    );

    if (response.status === 404) {
        return null;
    }

    if (!response.ok) {
        throw new Error("scratch_unavailable");
    }

    return await response.json();
}
