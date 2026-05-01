import { useState } from "react";
import {
  Plus,
  Edit,
  Trash2,
  Calendar,
  MapPin,
  Clock,
  Users,
  Search,
} from "lucide-react";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Checkbox } from "../../components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "../../components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";

interface Event {
  id: number;
  title: string;
  date: string;
  time: string;
  location: string;
  category: string;
  capacity: number;
  registered: number;
  status: string;
  checklist: {
    mc: boolean;
    sound: boolean;
    documentation: boolean;
    consumption: boolean;
  };
}

export default function EventsManagement() {
  const [searchTerm, setSearchTerm] = useState("");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);

  const [events, setEvents] = useState<Event[]>([
    {
      id: 1,
      title: "Vesak Day Celebration",
      date: "2026-05-12",
      time: "06:00 AM",
      location: "Main Hall",
      category: "Ceremony",
      capacity: 200,
      registered: 145,
      status: "confirmed",
      checklist: { mc: true, sound: true, documentation: true, consumption: false },
    },
    {
      id: 2,
      title: "Sunday Dharma Class",
      date: "2026-02-22",
      time: "09:00 AM",
      location: "Dharma Hall",
      category: "Study",
      capacity: 50,
      registered: 32,
      status: "confirmed",
      checklist: { mc: true, sound: false, documentation: true, consumption: true },
    },
    {
      id: 3,
      title: "Meditation & Mindfulness",
      date: "2026-02-25",
      time: "07:00 PM",
      location: "Meditation Room",
      category: "Meditation",
      capacity: 30,
      registered: 28,
      status: "confirmed",
      checklist: { mc: false, sound: true, documentation: false, consumption: true },
    },
    {
      id: 4,
      title: "Youth Dharma Workshop",
      date: "2026-03-08",
      time: "02:00 PM",
      location: "Community Center",
      category: "Study",
      capacity: 40,
      registered: 23,
      status: "pending",
      checklist: { mc: false, sound: false, documentation: false, consumption: false },
    },
  ]);

  const filteredEvents = events.filter((event) =>
    event.title.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleDeleteEvent = (id: number) => {
    if (confirm("Yakin ingin menghapus event ini?")) {
      setEvents(events.filter((event) => event.id !== id));
    }
  };

  const handleChecklistChange = (eventId: number, field: keyof Event["checklist"]) => {
    setEvents(
      events.map((event) => {
        if (event.id === eventId) {
          return {
            ...event,
            checklist: {
              ...event.checklist,
              [field]: !event.checklist[field],
            },
          };
        }
        return event;
      })
    );
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "confirmed":
        return "bg-green-100 text-green-700";
      case "pending":
        return "bg-yellow-100 text-yellow-700";
      case "cancelled":
        return "bg-red-100 text-red-700";
      default:
        return "bg-gray-100 text-gray-700";
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl text-[#8B0000] mb-2">Manajemen Event</h1>
          <p className="text-gray-600">
            Kelola event vihara, pendaftaran, dan kebutuhan pelaksanaannya
          </p>
        </div>
        <Button
          onClick={() => setIsAddModalOpen(true)}
          className="bg-[#F4A024] hover:bg-[#d88e1f] text-white px-6 py-6 rounded-xl"
        >
          <Plus size={20} className="mr-2" />
          Tambah Event Baru
        </Button>
      </div>

      {/* Search */}
      <Card className="p-4 rounded-2xl shadow-lg bg-white">
        <div className="relative">
          <Search
            className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
            size={20}
          />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari event..."
            className="pl-10 rounded-xl"
          />
        </div>
      </Card>

      {/* Events Table */}
      <Card className="rounded-2xl shadow-lg bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-[#F6F4EC]">
                <TableHead>Nama Event</TableHead>
                <TableHead>Date & Time</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Attendance</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Checklist</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredEvents.map((event) => (
                <TableRow key={event.id} className="hover:bg-[#F6F4EC]">
                  <TableCell className="text-gray-800">{event.title}</TableCell>
                  <TableCell>
                    <div className="text-sm">
                      <div className="flex items-center text-gray-800">
                        <Calendar size={14} className="mr-1 text-[#F4A024]" />
                        {new Date(event.date).toLocaleDateString()}
                      </div>
                      <div className="flex items-center text-gray-600">
                        <Clock size={14} className="mr-1 text-[#F4A024]" />
                        {event.time}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center text-sm text-gray-600">
                      <MapPin size={14} className="mr-1 text-[#F4A024]" />
                      {event.location}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge className="bg-[#F4A024] text-white rounded-lg">
                      {event.category}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center text-sm">
                      <Users size={14} className="mr-1 text-[#F4A024]" />
                      <span className="text-gray-800">
                        {event.registered}/{event.capacity}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge className={`${getStatusColor(event.status)} rounded-lg`}>
                      {event.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-2">
                      <label className="flex items-center space-x-1 cursor-pointer">
                        <Checkbox
                          checked={event.checklist.mc}
                          onCheckedChange={() => handleChecklistChange(event.id, "mc")}
                        />
                        <span className="text-xs text-gray-600">MC</span>
                      </label>
                      <label className="flex items-center space-x-1 cursor-pointer">
                        <Checkbox
                          checked={event.checklist.sound}
                          onCheckedChange={() =>
                            handleChecklistChange(event.id, "sound")
                          }
                        />
                        <span className="text-xs text-gray-600">Sound</span>
                      </label>
                      <label className="flex items-center space-x-1 cursor-pointer">
                        <Checkbox
                          checked={event.checklist.documentation}
                          onCheckedChange={() =>
                            handleChecklistChange(event.id, "documentation")
                          }
                        />
                        <span className="text-xs text-gray-600">Doc</span>
                      </label>
                      <label className="flex items-center space-x-1 cursor-pointer">
                        <Checkbox
                          checked={event.checklist.consumption}
                          onCheckedChange={() =>
                            handleChecklistChange(event.id, "consumption")
                          }
                        />
                        <span className="text-xs text-gray-600">Food</span>
                      </label>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex space-x-2">
                      <Button
                        size="sm"
                        onClick={() => setSelectedEvent(event)}
                        className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg"
                      >
                        <Edit size={16} />
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => handleDeleteEvent(event.id)}
                        className="bg-red-600 hover:bg-red-700 text-white rounded-lg"
                      >
                        <Trash2 size={16} />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Add/Edit Event Modal */}
      <Dialog
        open={isAddModalOpen || !!selectedEvent}
        onOpenChange={() => {
          setIsAddModalOpen(false);
          setSelectedEvent(null);
        }}
      >
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-2xl text-[#8B0000]">
              {selectedEvent ? "Edit Event" : "Tambah Event Baru"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="title">Judul Event</Label>
              <Input
                id="title"
                placeholder="Masukkan judul event"
                className="rounded-xl"
              />
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="date">Date</Label>
                <Input id="date" type="date" className="rounded-xl" />
              </div>
              <div>
                <Label htmlFor="time">Time</Label>
                <Input id="time" type="time" className="rounded-xl" />
              </div>
            </div>
            <div>
              <Label htmlFor="location">Location</Label>
              <Input
                id="location"
                placeholder="Enter location"
                className="rounded-xl"
              />
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="category">Category</Label>
                <Select>
                  <SelectTrigger className="rounded-xl">
                    <SelectValue placeholder="Pilih kategori" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ceremony">Ceremony</SelectItem>
                    <SelectItem value="study">Study</SelectItem>
                    <SelectItem value="meditation">Meditation</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="capacity">Capacity</Label>
                <Input
                  id="capacity"
                  type="number"
                  placeholder="Max attendees"
                  className="rounded-xl"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                placeholder="Enter event description"
                rows={4}
                className="rounded-xl"
              />
            </div>
            <div>
              <Label className="mb-3 block">Event Checklist</Label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center space-x-2 p-3 bg-[#F6F4EC] rounded-xl cursor-pointer">
                  <Checkbox />
                  <span className="text-sm">MC Assigned</span>
                </label>
                <label className="flex items-center space-x-2 p-3 bg-[#F6F4EC] rounded-xl cursor-pointer">
                  <Checkbox />
                  <span className="text-sm">Sound System</span>
                </label>
                <label className="flex items-center space-x-2 p-3 bg-[#F6F4EC] rounded-xl cursor-pointer">
                  <Checkbox />
                  <span className="text-sm">Documentation</span>
                </label>
                <label className="flex items-center space-x-2 p-3 bg-[#F6F4EC] rounded-xl cursor-pointer">
                  <Checkbox />
                  <span className="text-sm">Food/Consumption</span>
                </label>
              </div>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              onClick={() => {
                setIsAddModalOpen(false);
                setSelectedEvent(null);
              }}
              className="bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-xl"
            >
              Batal
            </Button>
            <Button className="bg-[#F4A024] hover:bg-[#d88e1f] text-white rounded-xl">
              {selectedEvent ? "Perbarui Event" : "Buat Event"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
