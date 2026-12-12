import { Editor } from "@tinymce/tinymce-react";
import { useMemo } from "react";
import { mediaUrl, uploadImage } from "../lib/api";

import "tinymce/tinymce";
import "tinymce/icons/default/icons";
import "tinymce/themes/silver";
import "tinymce/models/dom";
import "tinymce/plugins/advlist";
import "tinymce/plugins/autolink";
import "tinymce/plugins/lists";
import "tinymce/plugins/link";
import "tinymce/plugins/image";
import "tinymce/plugins/media";
import "tinymce/plugins/table";
import "tinymce/plugins/code";
import "tinymce/plugins/preview";
import "tinymce/plugins/searchreplace";
import "tinymce/plugins/visualblocks";
import "tinymce/plugins/wordcount";
import "tinymce/plugins/fullscreen";
import "tinymce/skins/ui/oxide/skin.min.css";

import contentCss from "tinymce/skins/content/default/content.min.css?raw";
import contentUiCss from "tinymce/skins/ui/oxide/content.min.css?raw";

type Props = {
  value: string;
  onChange: (html: string) => void;
};

export function ProductDescriptionEditor({ value, onChange }: Props) {
  const init = useMemo(
    () => ({
      height: 420,
      menubar: true,
      branding: false,
      promotion: false,
      skin: false,
      content_css: false,
      content_style: `${contentUiCss}\n${contentCss}\nbody { font-family: Georgia, 'Times New Roman', serif; font-size: 16px; }`,
      plugins:
        "advlist autolink lists link image media table code preview searchreplace visualblocks wordcount fullscreen",
      toolbar:
        "undo redo | blocks fontsize | bold italic underline forecolor backcolor | alignleft aligncenter alignright alignjustify | bullist numlist | link image media table | removeformat | fullscreen",
      fontsize_formats: "12px 14px 16px 18px 20px 24px 32px",
      automatic_uploads: true,
      images_reuse_filename: true,
      file_picker_types: "image",
      images_upload_handler: async (blobInfo: { blob: () => Blob; filename: () => string }) => {
        const blob = blobInfo.blob();
        const file = new File([blob], blobInfo.filename() || "image.jpg", { type: blob.type || "image/jpeg" });
        const result = await uploadImage(file, "products");
        return mediaUrl(result.absoluteUrl || result.url || result.path);
      },
      convert_urls: false,
    }),
    [],
  );

  return (
    <div className="product-desc-editor">
      <Editor licenseKey="gpl" value={value} init={init} onEditorChange={onChange} />
    </div>
  );
}
