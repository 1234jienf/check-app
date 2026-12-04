import OtherPassageList from "./OtherPassageList";

export default async function OtherPassagesPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const grade = params.grade === "1" ? 1 : params.grade === "2" ? 2 : null;
  const registrationParams = new URLSearchParams();

  for (const key of ["title", "source", "content"]) {
    if (typeof params[key] === "string") registrationParams.set(key, params[key]);
  }

  const unassignedOnly = params.grade === "unassigned";
  return (
    <OtherPassageList
      key={unassignedOnly ? "unassigned" : grade ?? "all"}
      grade={grade}
      unassignedOnly={unassignedOnly}
      registrationQuery={registrationParams.toString()}
    />
  );
}
