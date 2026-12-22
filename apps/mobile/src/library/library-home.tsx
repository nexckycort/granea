import {AutoBatch} from './auto-batch';
import { PasteOptions } from './paste-options';
import { pasteSelected, type PasteGroup } from '../editor/selective-paste';
import { router } from 'expo-router';
import {
  LayoutGrid, Pencil, Copy, ClipboardPaste,
  Bookmark,
  Download,
  Folder,
  FolderOpen,
  FolderPlus,
  Heart,
  Plus,
  Trash2,
} from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { showDialog } from '../components/ui/dialog';
import { NameSheet } from '../components/name-sheet';
import { Group, Row, Sheet } from '../components/ui/ui';
import { useEditing } from '../editor/editing-provider';
import {
  applyPhotoRecipe,
  builtInRecipes,
  pastePhotoEdit,
  uid,
  type Edit,
  type Recipe,
} from '../editor/model';
import { useExportQueue } from '../export/export-queue-provider';
import { useTranslation } from '../i18n/language-provider';
import { WelcomeScreen } from '../import/import-screens';
import { useImports } from '../import/imports-provider';
import { useBrowser } from '../library/browser-provider';
import { useCatalog } from '../library/catalog-provider';
import { LibraryScreen } from '../library/library-screen';
import { usePresetDraft } from '../presets/preset-draft-provider';
export function LibraryHome() {
  const t = useTranslation();
  const { db, setDB, update, markOnboard, toggleFavorite, buzz } = useCatalog();
  const { active, setCurrent, openPhoto, copiedEdit, setCopiedEdit } =
    useEditing();
  const { showExport } = useExportQueue();
  const { saveRecipe } = usePresetDraft();
  const { setImportMenu } = useImports();
  const { browser } = useBrowser();
  const {
    setAlbum,
    setSection,
    selected,
    setSelected,
    setRecipeFor,
    finishSelection,
  } = browser;
  const [target,setTarget]=useState<string>();
  const photo=db.photos.find(p=>p.id===target);
  const [creating, setCreating] = useState(false);
  const [choosingGroups, setChoosingGroups] = useState(false);
  const [batchMenu, setBatchMenu] = useState(false);
  const [albumMenu, setAlbumMenu] = useState(false);
  const [recipeMenu, setRecipeMenu] = useState(false);
  const recipes = [...db.recipes, ...builtInRecipes];
  function applyRecipe(recipe: Recipe, ids: string[]) {
    setDB((d) => ({
      ...d,
      photos: d.photos.map((p) =>
        ids.includes(p.id) ? applyPhotoRecipe(p, recipe) : p,
      ),
    }));
    finishSelection();
    setRecipeFor(null);
    setBatchMenu(false);
    buzz();
  }
  function copyPhotoEdit(id: string) {
    const source = db.photos.find((p) => p.id === id);
    if (!source) return;
    // Selection mode stays on so the photos to paste onto can be picked right away.
    setCopiedEdit(source.edit);
    setSelected([]);
    buzz();
  }
  function pasteEdit(source: Edit, ids: string[], groups?: PasteGroup[]) {
    const targets = new Set(ids);
    setDB((d) => ({
      ...d,
      photos: d.photos.map((p) =>
        targets.has(p.id) ? (groups ? pasteSelected(p, source, groups) : pastePhotoEdit(p, source)) : p,
      ),
    }));
    finishSelection();
    setBatchMenu(false);
    buzz();
  }
  function confirmRemoval(ids: string[], onRemoved: () => void) {
    showDialog(
      t(ids.length === 1 ? 'Eliminar de Granea' : 'Eliminar fotos'),
      t(
        ids.length === 1
          ? 'Se eliminará {count} proyecto de Granea. La foto original se conservará.'
          : 'Se eliminarán {count} proyectos de Granea. Las fotos originales se conservarán.',
        { count: ids.length },
      ),
      [
        { text: t('Cancelar'), style: 'cancel' },
        {
          text: t('Eliminar'),
          style: 'destructive',
          onPress: () => {
            setDB((d) => ({
              ...d,
              photos: d.photos.filter((p) => !ids.includes(p.id)),
            }));
            onRemoved();
          },
        },
      ],
    );
  }
  if (!db.onboarded)
    return (
      <WelcomeScreen
        onStart={() => {
          markOnboard();
          setImportMenu(true);
        }}
        onOpenLibrary={markOnboard}
      />
    );
  return (
    <>
      {' '}
      <LibraryScreen
        menu={p=>setTarget(p.id)}
        db={db}
        browser={browser}
        active={active}
        setImportMenu={setImportMenu}
        setBatchMenu={setBatchMenu}
        openSettings={() => router.push('/settings')}
        createAlbum={() => {
          setCreating(true);
        }}
        openAnalogCamera={() => router.push('/camera')}
        openPhoto={openPhoto}
        saveRecipe={saveRecipe}
        applyRecipe={applyRecipe}
        copied={copiedEdit !== null}
        chooseGroups={() => setChoosingGroups(true)}
        copyEdit={copyPhotoEdit}
        pasteEdit={(ids) => {
          if (copiedEdit) pasteEdit(copiedEdit, ids);
        }}
        setRecipes={(recipes) => update({ recipes })}
      />
      {choosingGroups && copiedEdit && <PasteOptions count={selected.length}
        close={() => setChoosingGroups(false)}
        apply={groups => {
          setChoosingGroups(false);
          pasteEdit(copiedEdit, selected, groups);
        }}
      />}
      {photo&&<Sheet visible title={t('Opciones de foto')} onClose={()=>setTarget(undefined)}>
        <ScrollView><Group>
          <Row title={t('Editar')} icon={Pencil} onPress={()=>{setTarget(undefined);finishSelection();openPhoto(photo.id);}}/>
          <Row title={t('Copiar edición')} icon={Copy} onPress={()=>{setTarget(undefined);copyPhotoEdit(photo.id);browser.setSelection(true);}}/>
          {copiedEdit&&<Row title={t('Pegar edición')} icon={ClipboardPaste} onPress={()=>{setTarget(undefined);pasteEdit(copiedEdit,[photo.id]);}}/>}
          <Row title={photo.favorite?t('Quitar de favoritas'):t('Añadir a favoritas')} icon={Heart} onPress={()=>{toggleFavorite(photo.id);setTarget(undefined);}}/>
          <Row title={t('Exportar')} icon={Download} onPress={()=>{setTarget(undefined);showExport([photo.id]);}}/>
          <Row title={t('Mover a álbum')} icon={FolderPlus} onPress={()=>{setTarget(undefined);browser.setSelection(true);setSelected([photo.id]);setAlbumMenu(true);}}/>
          <Row title={t('Eliminar de Granea')} icon={Trash2} divider={false}
            onPress={() => confirmRemoval([photo.id], () => {
              setSelected((ids) => ids.filter((id) => id !== photo.id));
              setTarget(undefined);
            })}
          />
        </Group></ScrollView>
      </Sheet>}
      <Sheet
        visible={batchMenu}
        title={t(
          selected.length === 1
            ? '{count} foto seleccionada'
            : '{count} fotos seleccionadas',
          { count: selected.length },
        )}
        onClose={() => setBatchMenu(false)}
      >
        <ScrollView>
        <Group>
          {selected.length>=2&&<Row icon={LayoutGrid} title={t('Crear Layout')} onPress={()=>{
            setBatchMenu(false);
            router.push({pathname:'/layout-grid',params:{ids:JSON.stringify(selected)}});
            finishSelection();
          }}/>}
          {selected.length===1&&<Row icon={Copy} title={t('Copiar edición')} onPress={()=>{setBatchMenu(false);copyPhotoEdit(selected[0]);}}/>}
          {copiedEdit&&<>
            <Row icon={ClipboardPaste} title={t('Pegar edición')} onPress={()=>pasteEdit(copiedEdit,selected)}/>
            <Row icon={ClipboardPaste} title={t('Pegar ajustes')} onPress={()=>{setBatchMenu(false);setChoosingGroups(true);}}/>
          </>}
          {batchMenu&&<AutoBatch selected={selected} done={()=>{setBatchMenu(false);finishSelection();}}/>}
          <Row
            title={t('Exportar lote')}
            icon={Download}
            onPress={() => {
              setBatchMenu(false);
              setCurrent(null);
              showExport(selected);
            }}
          />
          <Row
            title={t('Añadir a favoritas')}
            icon={Heart}
            onPress={() => {
              setDB((d) => ({
                ...d,
                photos: d.photos.map((p) =>
                  selected.includes(p.id) ? { ...p, favorite: true } : p,
                ),
              }));
              setBatchMenu(false);
              finishSelection();
            }}
          />
          <Row
            title={t('Mover a álbum')}
            icon={FolderPlus}
            onPress={() => {
              setBatchMenu(false);
              setAlbumMenu(true);
            }}
          />
          <Row
            title={t('Aplicar preset')}
            icon={Bookmark}
            onPress={() => {
              setBatchMenu(false);
              setRecipeMenu(true);
            }}
          />
          <Row
            title={t('Eliminar de Granea')}
            icon={Trash2}
            onPress={() => confirmRemoval(selected, () => {
              finishSelection();
              setBatchMenu(false);
            })}
          />
        </Group>
        </ScrollView>
      </Sheet>
      <Sheet
        visible={recipeMenu}
        title={t('Aplicar preset')}
        onClose={() => setRecipeMenu(false)}
      >
        <ScrollView style={{ maxHeight: 360 }}>
          <Group>
            {recipes.map((r) => (
              <Row
                key={r.id}
                title={builtInRecipes.includes(r) ? t(r.name) : r.name}
                subtitle={t(r.description)}
                icon={Bookmark}
                onPress={() => {
                  setRecipeMenu(false);
                  applyRecipe(r, selected);
                }}
              />
            ))}
          </Group>
        </ScrollView>
      </Sheet>
      <Sheet
        visible={albumMenu}
        title={t('Mover a álbum')}
        onClose={() => setAlbumMenu(false)}
      >
        <Group>
          {db.albums.map((a) => (
            <Row
              key={a.id}
              title={a.name}
              icon={Folder}
              onPress={() => {
                setDB((d) => ({
                  ...d,
                  photos: d.photos.map((p) =>
                    selected.includes(p.id) ? { ...p, albumId: a.id } : p,
                  ),
                }));
                setAlbumMenu(false);
                finishSelection();
              }}
            />
          ))}
          <Row
            title={t('Sin álbum')}
            icon={FolderOpen}
            onPress={() => {
              setDB((d) => ({
                ...d,
                photos: d.photos.map((p) =>
                  selected.includes(p.id) ? { ...p, albumId: undefined } : p,
                ),
              }));
              setAlbumMenu(false);
              finishSelection();
            }}
          />
          <Row
            title={t('Crear álbum')}
            icon={Plus}
            onPress={() => {
              setAlbumMenu(false);
              setCreating(true);
            }}
          />
        </Group>
      </Sheet>
      {creating ? (
        <NameSheet
          title={t('Nuevo álbum')}
          placeholder={t('Nombre del álbum')}
          onClose={() => setCreating(false)}
          onSave={(name) => {
            const id = uid();
            setDB((d) => ({
              ...d,
              albums: [...d.albums, { id, name }],
              photos: d.photos.map((p) =>
                selected.includes(p.id) ? { ...p, albumId: id } : p,
              ),
            }));
            setSection('Álbumes');
            setAlbum(id);
            finishSelection();
            setCreating(false);
            buzz();
          }}
        />
      ) : null}
    </>
  );
}
