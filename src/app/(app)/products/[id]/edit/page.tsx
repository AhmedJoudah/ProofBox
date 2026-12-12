import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";
import { getProduct, listMemberOptions, signedUrl, toFormValues } from "@/lib/products/queries";
import { getAccount } from "@/lib/account";
import { BUCKETS } from "@/lib/catalog";
import { isUUID } from "@/lib/parse";
import { ProductForm } from "@/components/products/product-form";
import { PageHeader } from "@/components/page-header";
import { updateProduct } from "../../actions";

export const metadata: Metadata = { title: "Edit product" };

export default async function EditProductPage({ params }: PageProps<"/products/[id]/edit">) {
  const user = await getCurrentUser();
  const { id } = await params;
  if (!isUUID(id)) notFound();
  const product = await getProduct(id);
  if (!product) notFound();

  const imageUrl = await signedUrl(BUCKETS.productImages.id, product.image_path);
  let receipt: { id: string; filename: string } | null = null;
  if (product.receipt_id) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("receipts")
      .select("id, original_filename")
      .eq("id", product.receipt_id)
      .maybeSingle();
    if (data) receipt = { id: data.id, filename: data.original_filename };
  }

  return (
    <>
      <PageHeader title="Edit product" back={{ href: `/products/${id}`, label: product.product_name }} />
      <div className="max-w-3xl">
        <ProductForm
          action={updateProduct.bind(null, id)}
          initial={toFormValues(product)}
          userId={user.id}
          imageUrl={imageUrl}
          receipt={receipt}
          members={(await getAccount()).isPlus ? await listMemberOptions() : undefined}
          submitLabel="Save changes"
          cancelHref={`/products/${id}`}
        />
      </div>
    </>
  );
}
