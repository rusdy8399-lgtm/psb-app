"use client";

import { useEffect, useState, useRef } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Edit, Trash2, Building2, Upload, ImageIcon } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import Image from "next/image";
import { AdminTableSkeleton } from "@/components/admin/AdminSkeletons";
import { uploadClientFile } from "@/lib/client-upload";

interface FasilitasData {
  id: string;
  nama: string;
  deskripsi: string;
  fotoUrl: string;
}

export default function FasilitasCMSPage() {
  const [data, setData] = useState<FasilitasData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<FasilitasData | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const uploadControllerRef = useRef<AbortController | null>(null);
  
  // Form State
  const [formData, setFormData] = useState({
    nama: "",
    deskripsi: "",
    fotoUrl: "",
  });

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const response = await fetch("/api/admin/fasilitas");
      const result = await response.json();
      setData(result);
    } catch {
      toast.error("Gagal mengambil data fasilitas");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (uploadControllerRef.current) {
      uploadControllerRef.current.abort();
    }
    const controller = new AbortController();
    uploadControllerRef.current = controller;

    setIsUploading(true);
    const toastId = toast.loading("Mengunggah foto fasilitas...");

    try {
      const url = await uploadClientFile(file, { signal: controller.signal });
      setFormData(prev => ({ ...prev, fotoUrl: url }));
      toast.success("Foto berhasil diunggah", { id: toastId });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Gagal mengunggah foto";
      if (!msg.includes("dibatalkan")) {
        toast.error(msg, { id: toastId });
      } else {
        toast.dismiss(toastId);
      }
    } finally {
      setIsUploading(false);
      uploadControllerRef.current = null;
      e.target.value = "";
    }
  };

  const handleCloseDialog = () => {
    if (uploadControllerRef.current) {
      uploadControllerRef.current.abort();
      uploadControllerRef.current = null;
      setIsUploading(false);
    }
    setIsDialogOpen(false);
  };

  const handleOpenDialog = (item: FasilitasData | null = null) => {
    if (item) {
      setEditingItem(item);
      setFormData({
        nama: item.nama,
        deskripsi: item.deskripsi,
        fotoUrl: item.fotoUrl,
      });
    } else {
      setEditingItem(null);
      setFormData({
        nama: "",
        deskripsi: "",
        fotoUrl: "",
      });
    }
    setIsDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const method = editingItem ? "PUT" : "POST";
    const url = editingItem ? `/api/admin/fasilitas/${editingItem.id}` : "/api/admin/fasilitas";

    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      if (response.ok) {
        toast.success(editingItem ? "Fasilitas diperbarui" : "Fasilitas baru ditambahkan");
        setIsDialogOpen(false);
        fetchData();
      } else {
        toast.error("Terjadi kesalahan");
      }
    } catch {
      toast.error("Gagal menyimpan data");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Hapus fasilitas ini?")) return;
    
    try {
      const response = await fetch(`/api/admin/fasilitas/${id}`, { method: "DELETE" });
      if (response.ok) {
        toast.success("Fasilitas dihapus");
        fetchData();
      }
    } catch {
      toast.error("Gagal menghapus fasilitas");
    }
  };

  return (
    <div className="space-y-10 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center p-8 bg-white rounded-2xl border border-slate-100 shadow-[0_8px_30px_rgb(0,0,0,0.02)] gap-4">
        <div>
          <h2 className="text-2xl font-bold font-heading text-slate-800 tracking-tight flex items-center gap-3">
             <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                <Building2 className="w-5 h-5" /> 
             </div>
             Manajemen Fasilitas
          </h2>
          <p className="text-sm text-slate-500 mt-1">Kelola daftar sarana dan prasarana penunjang kenyamanan santri.</p>
        </div>
        <Button onClick={() => handleOpenDialog()} className="gap-2 bg-primary hover:bg-[#143d24] h-11 px-6 font-bold rounded-xl shadow-lg shadow-primary/10 transition-all active:scale-[0.98]">
          <Plus className="w-4 h-4" /> Tambah Fasilitas
        </Button>
      </div>

      <div className="bg-white p-8 rounded-2xl border border-slate-100 shadow-[0_8px_30px_rgb(0,0,0,0.02)]">
        {isLoading ? (
          <AdminTableSkeleton rows={3} />
        ) : (
          <div className="border border-slate-100 rounded-2xl overflow-hidden shadow-sm">
            <Table>
              <TableHeader className="bg-slate-50/50 border-b border-slate-100 h-14">
                <TableRow className="hover:bg-transparent border-none">
                  <TableHead className="w-24 font-bold text-[10px] uppercase tracking-widest text-slate-400 pl-6">Foto</TableHead>
                  <TableHead className="font-bold text-[10px] uppercase tracking-widest text-slate-400">Nama Fasilitas</TableHead>
                  <TableHead className="text-right font-bold text-[10px] uppercase tracking-widest text-slate-400 pr-8">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.length > 0 ? (
                  data.map((item) => (
                    <TableRow key={item.id} className="hover:bg-slate-50/50 transition-colors border-b border-slate-50 last:border-none group">
                      <TableCell className="pl-6">
                        <div className="relative w-16 h-10 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-sm transition-transform duration-300 group-hover:scale-105 flex items-center justify-center">
                          {item.fotoUrl ? (
                            <Image 
                              src={item.fotoUrl} 
                              alt={item.nama} 
                              fill 
                              className="object-cover"
                              sizes="64px"
                            />
                          ) : (
                            <ImageIcon className="w-5 h-5 text-slate-300" />
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <p className="font-bold text-slate-700 text-sm leading-snug">{item.nama}</p>
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1.5 opacity-60 line-clamp-1 max-w-md italic">{item.deskripsi}</p>
                      </TableCell>
                      <TableCell className="text-right pr-6">
                        <div className="flex justify-end gap-1">
                          <Button onClick={() => handleOpenDialog(item)} variant="ghost" size="icon" className="text-slate-400 hover:text-primary hover:bg-primary/5 h-10 w-10 rounded-lg">
                            <Edit className="w-4 h-4" />
                          </Button>
                          <Button onClick={() => handleDelete(item.id)} variant="ghost" size="icon" className="text-slate-400 hover:text-red-500 hover:bg-red-50 h-10 w-10 rounded-lg">
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={3} className="h-40 text-center text-slate-400 font-medium italic">Belum ada data fasilitas.</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <Dialog open={isDialogOpen} onOpenChange={(open) => {
        if (!open) handleCloseDialog();
        else setIsDialogOpen(true);
      }}>
        <DialogContent className="max-w-2xl overflow-y-auto max-h-[90vh] rounded-[24px] border-none shadow-2xl p-0">
          <DialogHeader className="p-8 bg-slate-50/50 border-b border-slate-100">
            <DialogTitle className="font-heading text-xl font-bold flex items-center gap-3 text-slate-800">
               <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                <Building2 className="w-5 h-5" /> 
               </div>
               {editingItem ? "Edit Fasilitas" : "Tambah Fasilitas Baru"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="p-8 space-y-8">
            <div className="space-y-2.5">
              <Label className="font-bold text-slate-700 text-sm ml-1">Nama Fasilitas</Label>
              <Input 
                required 
                value={formData.nama} 
                onChange={(e) => setFormData({...formData, nama: e.target.value})} 
                placeholder="Contoh: Gedung Madrasah Unit 2" 
                className="h-12 rounded-xl border-slate-200 bg-slate-50/30 focus:bg-white shadow-none focus:ring-2 focus:ring-primary/10"
              />
            </div>
            <div className="space-y-2.5">
              <Label className="font-bold text-slate-700 text-sm ml-1">Deskripsi Fasilitas</Label>
              <Textarea 
                required 
                value={formData.deskripsi} 
                onChange={(e) => setFormData({...formData, deskripsi: e.target.value})} 
                placeholder="Tuliskan kegunaan atau kapasitas fasilitas ini..."
                className="min-h-30 rounded-xl border-slate-200 bg-slate-50/30 focus:bg-white shadow-none focus:ring-2 focus:ring-primary/10"
              />
            </div>
            
            <div className="space-y-4 p-6 bg-[#FAFAF8] rounded-2xl border border-slate-100">
               <Label className="font-bold text-slate-700 text-sm flex items-center gap-2 mb-2">
                 <div className="w-1.5 h-1.5 rounded-full bg-primary" /> Foto Fasilitas
               </Label>
               <div className="flex flex-col md:flex-row gap-6 items-start md:items-center">
                  <div className="relative group overflow-hidden rounded-xl aspect-video w-full md:w-56 bg-slate-200 border border-slate-300 shadow-inner">
                     {formData.fotoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={formData.fotoUrl} className="w-full h-full object-cover" alt="prev" />
                     ) : (
                        <div className="absolute inset-0 flex items-center justify-center text-slate-400"><ImageIcon className="w-8 h-8 opacity-20" /></div>
                     )}
                     <label className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300 cursor-pointer backdrop-blur-sm">
                        <Upload className="text-white w-8 h-8 mb-2 animate-bounce" />
                        <span className="text-white text-[10px] font-bold uppercase tracking-widest">Ganti Foto</span>
                        <input type="file" className="hidden" accept="image/*" onChange={handleFileUpload} disabled={isUploading} />
                     </label>
                  </div>
                  <div className="flex-1 space-y-3">
                     <Input value={formData.fotoUrl} onChange={(e) => setFormData({...formData, fotoUrl: e.target.value})} placeholder="URL Foto..." className="h-9 text-[10px] font-mono rounded-lg border-slate-200" />
                     <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest opacity-60">Klik area preview untuk mengunggah penampakan fasilitas.</p>
                  </div>
               </div>
            </div>

            <DialogFooter className="pt-8 border-t border-slate-100 flex gap-3">
              <Button type="button" variant="outline" onClick={handleCloseDialog} className="h-12 font-bold rounded-xl border-slate-200 px-8 text-slate-600 hover:bg-slate-50">
                Batal
              </Button>
              <Button type="submit" className="h-12 bg-primary hover:bg-[#143d24] font-bold rounded-xl px-10 shadow-lg shadow-primary/20 transition-all active:scale-[0.98]" disabled={isUploading}>
                {isUploading ? "Mengunggah..." : (editingItem ? "Simpan Perbaikan" : "Publish Fasilitas")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
