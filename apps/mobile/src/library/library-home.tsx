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
import { haptic } from '../components/ui/haptics';
import { showToast } from '../components/ui/toast';
import { restorePhotos, takePhotos } from './remove-photos';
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
  const { db, setDB, update, entry, markOnboard, toggleFavorite } = useCatalog();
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
    selectedIds,
    setSelected,
    finishSelection,
  } = browser;
  const [target,setTarget]=useState<string>();
  const photo=target===undefined?undefined:db.photos.find(p=>p.id===target);
  const [sheet,showSheet]=useState<'creating'|'choosingGroups'|'batchMenu'|'albumMenu'|'recipeMenu'|null>(null);
  function closeSheet(name:typeof sheet){showSheet(current=>current===name?null:current);}
  const creating=sheet==='creating';
  const choosingGroups=sheet==='choosingGroups';
  const batchMenu=sheet==='batchMenu';
  const albumMenu=sheet==='albumMenu';
  const recipeMenu=sheet==='recipeMenu';

  const recipes = [...db.recipes, ...builtInRecipes];
  function applyRecipe(recipe: Recipe, ids: string[]) {
    const targets = new Set(ids);
    setDB((d) => ({
      ...d,
      photos: d.photos.map((p) =>
        targets.has(p.id) ? applyPhotoRecipe(p, recipe) : p,
      ),
    }));
    finishSelection();

    closeSheet('batchMenu');
    haptic('success');
    showToast(t('Preset aplicado'));
  }
  function copyPhotoEdit(id: string) {
    const source = db.photos.find((p) => p.id === id);
    if (!source) return;
    // Selection mode stays on so the photos to paste onto can be picked right away.
    setCopiedEdit(source.edit);
    setSelected([]);
    haptic('success');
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
    closeSheet('batchMenu');
    haptic('success');
    showToast(t('Edición pegada'));
  }
  // Files stay on disk until the sweep of the next launch, so undoing only puts the records back.
  function remove(ids: string[]) {
    const targets = new Set(ids);
    const removed = takePhotos(db.photos, targets);
    setDB((d) => ({ ...d, photos: d.photos.filter((p) => !targets.has(p.id)) }));
    showToast(
      t(removed.length === 1 ? 'Foto eliminada' : '{count} fotos eliminadas', { count: removed.length }),
      {
        text: t('Deshacer'),
        onPress: () => setDB((d) => ({ ...d, photos: restorePhotos(d.photos, removed) })),
      },
    );
  }
  function removeSelected(ids: string[]) {
    const run = () => {
      remove(ids);
      finishSelection();
      closeSheet('batchMenu');
    };
    if (ids.length === 1) {
      haptic('warn');
      run();
      return;
    }
    showDialog(
      t('Eliminar fotos'),
      t('Se eliminarán {count} proyectos de Granea. Las fotos originales se conservarán.', { count: ids.length }),
      [
        { text: t('Cancelar'), style: 'cancel' },
        { text: t('Eliminar'), style: 'destructive', onPress: run },
      ],
    );
  }
  if (entry==='welcome')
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
        setBatchMenu={visible=>showSheet(visible?'batchMenu':null)}
        openSettings={() => router.push('/settings')}
        createAlbum={() => {
          showSheet('creating');
        }}
        openAnalogCamera={() => router.push('/camera')}
        openPhoto={openPhoto}
        saveRecipe={saveRecipe}
        applyRecipe={applyRecipe}
        copied={copiedEdit !== null}
        chooseGroups={() => showSheet('choosingGroups')}
        copyEdit={copyPhotoEdit}
        pasteEdit={(ids) => {
          if (copiedEdit) pasteEdit(copiedEdit, ids);
        }}
        setRecipes={(recipes) => update({ recipes })}
      />
      {choosingGroups && copiedEdit && <PasteOptions count={selected.length}
        close={() => closeSheet('choosingGroups')}
        apply={groups => {
          closeSheet('choosingGroups');
          pasteEdit(copiedEdit, selected, groups);
        }}
      />}
      {photo&&<Sheet visible title={t('Opciones de foto')} onClose={()=>setTarget(undefined)}>
        <ScrollView><Group>
          <Row title={t('Editar')} icon={Pencil} onPress={()=>{setTarget(undefined);finishSelection();openPhoto(photo.id);}}/>
          <Row title={t('Copiar edición')} icon={Copy} onPress={()=>{setTarget(undefined);copyPhotoEdit(photo.id);browser.startSelection();}}/>
          {copiedEdit&&<Row title={t('Pegar edición')} icon={ClipboardPaste} onPress={()=>{setTarget(undefined);pasteEdit(copiedEdit,[photo.id]);}}/>}
          <Row title={photo.favorite?t('Quitar de favoritas'):t('Añadir a favoritas')} icon={Heart} onPress={()=>{toggleFavorite(photo.id);setTarget(undefined);}}/>
          <Row title={t('Exportar')} icon={Download} onPress={()=>{setTarget(undefined);showExport([photo.id]);}}/>
          <Row title={t('Mover a álbum')} icon={FolderPlus} onPress={()=>{setTarget(undefined);browser.startSelection();setSelected([photo.id]);showSheet('albumMenu');}}/>
          <Row title={t('Eliminar de Granea')} icon={Trash2} danger divider={false}
            onPress={() => {
              setTarget(undefined);
              setSelected((ids) => ids.filter((id) => id !== photo.id));
              haptic('warn');
              remove([photo.id]);
            }}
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
        onClose={() => closeSheet('batchMenu')}
      >
        <ScrollView>
        <Group>
          {selected.length>=2&&<Row icon={LayoutGrid} title={t('Crear Layout')} onPress={()=>{
            closeSheet('batchMenu');
            router.push({pathname:'/layout-grid',params:{ids:JSON.stringify(selected)}});
            finishSelection();
          }}/>}
          {selected.length===1&&<Row icon={Copy} title={t('Copiar edición')} onPress={()=>{closeSheet('batchMenu');copyPhotoEdit(selected[0]);}}/>}
          {copiedEdit&&<>
            <Row icon={ClipboardPaste} title={t('Pegar edición')} onPress={()=>pasteEdit(copiedEdit,selected)}/>
            <Row icon={ClipboardPaste} title={t('Pegar ajustes')} onPress={()=>{closeSheet('batchMenu');showSheet('choosingGroups');}}/>
          </>}
          {batchMenu&&<AutoBatch selected={selected} done={()=>{closeSheet('batchMenu');finishSelection();}}/>}
          <Row
            title={t(selected.length === 1 ? 'Exportar' : 'Exportar lote')}
            icon={Download}
            onPress={() => {
              closeSheet('batchMenu');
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
                  selectedIds.has(p.id) ? { ...p, favorite: true } : p,
                ),
              }));
              closeSheet('batchMenu');
              finishSelection();
            }}
          />
          <Row
            title={t('Mover a álbum')}
            icon={FolderPlus}
            onPress={() => {
              closeSheet('batchMenu');
              showSheet('albumMenu');
            }}
          />
          <Row
            title={t('Aplicar preset')}
            icon={Bookmark}
            onPress={() => {
              closeSheet('batchMenu');
              showSheet('recipeMenu');
            }}
          />
          <Row
            title={t('Eliminar de Granea')}
            icon={Trash2}
            danger
            onPress={() => removeSelected(selected)}
          />
        </Group>
        </ScrollView>
      </Sheet>
      <Sheet
        visible={recipeMenu}
        title={t('Aplicar preset')}
        onClose={() => closeSheet('recipeMenu')}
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
                  closeSheet('recipeMenu');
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
        onClose={() => closeSheet('albumMenu')}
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
                    selectedIds.has(p.id) ? { ...p, albumId: a.id } : p,
                  ),
                }));
                closeSheet('albumMenu');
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
                  selectedIds.has(p.id) ? { ...p, albumId: undefined } : p,
                ),
              }));
              closeSheet('albumMenu');
              finishSelection();
            }}
          />
          <Row
            title={t('Crear álbum')}
            icon={Plus}
            onPress={() => {
              closeSheet('albumMenu');
              showSheet('creating');
            }}
          />
        </Group>
      </Sheet>
      {creating ? (
        <NameSheet
          title={t('Nuevo álbum')}
          placeholder={t('Nombre del álbum')}
          onClose={() => closeSheet('creating')}
          onSave={(name) => {
            const id = uid();
            setDB((d) => ({
              ...d,
              albums: [...d.albums, { id, name }],
              photos: d.photos.map((p) =>
                selectedIds.has(p.id) ? { ...p, albumId: id } : p,
              ),
            }));
            setSection('Álbumes');
            setAlbum(id);
            finishSelection();
            closeSheet('creating');
            haptic('success');
            showToast(t('Álbum creado'));
          }}
        />
      ) : null}
    </>
  );
}
