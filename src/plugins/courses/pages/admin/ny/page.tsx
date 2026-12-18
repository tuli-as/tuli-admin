import { PageHeader } from "@/components/admin/page-kit";
import { requireAdminPage } from "@/lib/auth/admin";
import CourseForm from "../CourseForm";
import { getWords } from "@/lib/tenant/get-words";

export const metadata = { title: "Nytt kurs" };

export default async function NewCoursePage() {
  await requireAdminPage();
  const w = await getWords();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader back={{ href: "/admin/kurs", label: "Kurs" }} title="Nytt kurs" summary="Først kurset, så legger du til datoene." className="mb-0" />
      <CourseForm initial={{ kind: "enkelt", title: "", description: "", location: "", price: "", vatRate: 25, capacity: "8", cancelHours: "48", published: false }} locked={false} titleExample={w.courseExample} />
    </div>
  );
}
