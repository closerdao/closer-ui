import { useState } from 'react';

import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';

import Photo from './Photo';
import UploadPhoto from './UploadPhoto/UploadPhoto';
import Heading from './ui/Heading';

interface Props {
  value?: string | null;
  onChange?: (photo: string | null) => void;
  label?: string;
  // Accepted from FormField but never applied.
  required?: boolean;
}

const PhotoEditor = ({ value = null, onChange, label = 'Photo' }: Props) => {
  const t = useTranslations();
  const [photo, setPhoto] = useState(value);

  const addPhoto = (photoId: string) => {
    setPhoto(photoId);
    if (onChange) onChange(photoId);
  };

  const deletePhoto = () => {
    setPhoto(null);
    if (onChange) onChange(null);
  };

  return (
    <div className="photo-group">
      <Heading level={5} className="mb-4">
        {label}
      </Heading>

      <div className="grid grid-cols-8 gap-4 mb-4">
        {photo ? (
          <div className="relative">
            <Photo id={photo} />
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault();
                if (confirm(t('photos_editor_confirm_delete'))) {
                  deletePhoto();
                }
              }}
              className="absolute flex top-0 right-0 z-10 p-1"
            >
              <X className="text-red-500 drop-shadow w-8 h-8 shadow-md" />
            </a>
          </div>
        ) : (
          <div className="w-full py-4">
            <p className="italic">{t('photos_editor_no_photos')}</p>
          </div>
        )}
      </div>

      <div className="actions">
        <UploadPhoto
          isMinimal
          multiple={false}
          onSave={(id) => addPhoto(Array.isArray(id) ? id[0] : id)}
          label="Add photo"
        />
      </div>
    </div>
  );
};

export default PhotoEditor;
