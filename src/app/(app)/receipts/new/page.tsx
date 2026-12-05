import type { Metadata } from "next";
import { Lock } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/current-user";
import { ReceiptUploader } from "@/components/receipts/receipt-uploader";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Upload receipt" };

export default async function NewReceiptPage() {
  const user = await getCurrentUser();
  return (
    <>
      <PageHeader
        title="Upload receipt"
        description="Store the original receipt or invoice, then register the products on it."
        back={{ href: "/products", label: "Products" }}
      />
      <div className="max-w-2xl space-y-4">
        <ReceiptUploader userId={user.id} />
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Lock className="mt-0.5 size-4 shrink-0" />
          Receipts are stored privately. Only you can open them. Automatic reading of the receipt (OCR)
          is added in the next stage; for now you type the product details after uploading.
        </p>
      </div>
    </>
  );
}
