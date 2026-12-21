import { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { api, type Translate } from "./client";

const storage = () => api().storage.from("equipment-photos");

async function compress(file: File) {
  if (
    !file.type.startsWith("image/") ||
    file.type === "image/svg+xml" ||
    file.size > 32 * 1024 * 1024
  )
    throw Error();
  const image = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  const canvas = document.createElement("canvas");
  try {
    const scale = Math.min(1, 800 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error();
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  } finally {
    image.close();
  }
  // Only pixels are encoded, without original GPS or camera metadata.
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error())),
      "image/jpeg",
      0.83,
    ),
  );
}

export function usePhotos(owner: string) {
  const [files, setFiles] = useState<Set<string>>(new Set());
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let valid = true;
    async function load() {
      const names = new Set<string>();
      for (let offset = 0; ; offset += 100) {
        const { data, error } = await storage().list(owner, {
          limit: 100,
          offset,
          sortBy: { column: "name", order: "asc" },
        });
        if (!valid) return;
        if (error) {
          setState("failed");
          return;
        }
        for (const file of data) names.add(file.name);
        if (data.length < 100) break;
      }
      setFiles(names);
      setState("ready");
    }
    void load();
    return () => {
      valid = false;
    };
  }, [owner, attempt]);
  return {
    state,
    retry() {
      setState("loading");
      retry((n) => n + 1);
    },
    forExercise(id: string) {
      const name = id + ".jpg";
      return {
        path: owner + "/" + name,
        exists: files.has(name),
        setExists(value: boolean) {
          setFiles((old) => {
            const next = new Set(old);
            if (value) next.add(name);
            else next.delete(name);
            return next;
          });
        },
      };
    },
  };
}

type Photo = ReturnType<ReturnType<typeof usePhotos>["forExercise"]>;
export function PrivateImage({
  path,
  alt,
  small = false,
}: {
  path: string;
  alt: string;
  small?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [url, setUrl] = useState("");
  const [failed, fail] = useState(false);
  useEffect(() => {
    let active = true,
      src = "";
    async function load() {
      const { data, error } = await storage().download(
        path,
        {},
        { cache: "no-store" },
      );
      if (!active) return;
      if (error) {
        fail(true);
        return;
      }
      src = URL.createObjectURL(data);
      setUrl(src);
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        void load();
      }
    });
    observer.observe(ref.current!);
    return () => {
      active = false;
      observer.disconnect();
      if (src) URL.revokeObjectURL(src);
    };
  }, [path]);
  return (
    <span
      ref={ref}
      className={small ? "block size-14 shrink-0" : "block min-h-8"}
    >
      {url ? (
        <img
          alt={alt}
          className={
            small
              ? "size-14 rounded-lg object-cover"
              : "max-h-96 w-full rounded-xl object-contain"
          }
          src={url}
        />
      ) : failed ? (
        <span role="alert">{small ? "⚠" : alt + " ⚠"}</span>
      ) : (
        "…"
      )}
    </span>
  );
}

export function ExercisePhoto({
  photo,
  t,
  busy,
  setBusy,
}: {
  photo: Photo;
  t: Translate;
  busy: boolean;
  setBusy: (value: boolean) => void;
}) {
  const [message, tell] = useState("");
  const [version, refresh] = useState(0);
  const camera = useRef<HTMLInputElement>(null),
    gallery = useRef<HTMLInputElement>(null);
  async function change(file?: File) {
    if (busy) return;
    if (
      !file &&
      !confirm(t("Deze privéfoto verwijderen?", "Remove this private photo?"))
    )
      return;
    setBusy(true);
    tell(t("Even geduld…", "Working…"));
    try {
      if (file) {
        const jpeg = await compress(file);
        const { error } = await storage().upload(photo.path, jpeg, {
          upsert: photo.exists,
          cacheControl: "0",
          contentType: "image/jpeg",
        });
        if (error) throw error;
      } else {
        const { error } = await storage().remove([photo.path]);
        if (error) throw error;
      }
      photo.setExists(!!file);
      refresh((n) => n + 1);
      tell(
        file
          ? t("Foto opgeslagen.", "Photo saved.")
          : t("Foto verwijderd.", "Photo removed."),
      );
    } catch {
      tell(
        t(
          "Niet gelukt. Controleer je verbinding en probeer opnieuw. Kies een foto van maximaal 32 MB.",
          "Action failed. Check your connection and try again. Choose a photo up to 32 MB.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <fieldset className="min-w-0 grid gap-3" disabled={busy}>
      <legend className="mb-2 font-bold">
        {t("Privéfoto", "Private photo")}
      </legend>
      {photo.exists && (
        <PrivateImage
          key={version}
          path={photo.path}
          alt={t("Mijn toestelfoto", "My equipment photo")}
        />
      )}
      {[camera, gallery].map((ref, i) => (
        <input
          key={i}
          style={{ display: "none" }}
          type="file"
          ref={ref}
          capture={i === 0 ? "environment" : undefined}
          accept="image/*"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void change(file);
          }}
        />
      ))}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => camera.current?.click()}>
          <Camera size={18} />
          {t("Foto maken", "Take photo")}
        </button>
        <button type="button" onClick={() => gallery.current?.click()}>
          <ImagePlus size={18} />
          {photo.exists
            ? t("Foto vervangen", "Replace photo")
            : t("Foto kiezen", "Choose photo")}
        </button>
        {photo.exists && (
          <button type="button" onClick={() => change()}>
            <Trash2 size={18} />
            {t("Foto verwijderen", "Remove photo")}
          </button>
        )}
      </div>
      <small>
        {t(
          "Alleen jij ziet deze foto. Een nieuwe foto vervangt de vorige.",
          "Only you can see this photo. A new photo replaces the previous one.",
        )}
      </small>
      <span role="status">{message}</span>
    </fieldset>
  );
}
