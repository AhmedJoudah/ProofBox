import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";
import { isUUID } from "@/lib/parse";
import { listMemberOptions, listProductsForReceipt } from "@/lib/products/queries";
import { getAccount } from "@/lib/account";
import { UpgradePrompt } from "@/components/plans/plan-ui";
import type { ProductValues } from "@/lib/products/input";
import { ProductForm } from "@/components/products/product-form";
import { PageHeader } from "@/components/page-header";
import { createProduct } from "../actions";

export const metadata: Metadata = { title: "Add product" };

export default async function NewProductPage({ searchParams }: PageProps<"/products/new">) {
  const user = await getCurrentUser();
  const account = await getAccount();
  const sp = await searchParams;

  if (account.atProductLimit) {
    return (
      <>
        <PageHeader title="Add product" back={{ href: "/products", label: "Products" }} />
        <div className="max-w-3xl">
          <UpgradePrompt title={`You have reached the Free plan limit of ${account.productLimit} products`} feature="products">
            Your products stay safe. To add more, upgrade to ProofBox Plus, or delete a product you no longer need.
          </UpgradePrompt>
        </div>
      </>
    );
  }
  const receiptParam = typeof sp.receipt === "string" ? sp.receipt : "";

  let receipt: { id: string; filename: string } | null = null;
  const initial: ProductValues = { category: "other", currency: "TRY" };

  if (receiptParam && isUUID(receiptParam)) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("receipts")
      .select("id, original_filename")
      .eq("id", receiptParam)
      .maybeSingle();
    if (data) {
      receipt = { id: data.id, filename: data.original_filename };
      // Reuse store, date and invoice number from products already added from this receipt
      const [first] = await listProductsForReceipt(data.id);
      if (first) {
        initial.purchase_date = first.purchase_date ?? "";
        initial.seller_name = first.seller_name ?? "";
        initial.invoice_number = first.invoice_number ?? "";
        initial.currency = first.currency;
      }
    }
  }

  return (
    <>
      <PageHeader
        title="Add product"
        description="Fields marked * are required. You can complete the rest later."
        back={receipt ? { href: `/receipts/${receipt.id}`, label: "Back to receipt" } : { href: "/products", label: "Products" }}
      />
      <div className="max-w-3xl">
        <ProductForm
          action={createProduct}
          initial={initial}
          userId={user.id}
          receipt={receipt}
          members={account.isPlus ? await listMemberOptions() : undefined}
          submitLabel="Save product"
          cancelHref={receipt ? `/receipts/${receipt.id}` : "/products"}
        />
      </div>
    </>
  );
}
