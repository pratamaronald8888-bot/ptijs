import { useState } from "react";
import { Package, Plus, Search, AlertCircle, CheckCircle } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { Input } from "../../components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/ui/table";

interface InventoryItem {
  id: number;
  name: string;
  category: string;
  quantity: number;
  status: "Available" | "Borrowed" | "Low Stock";
  location: string;
  lastUpdated: string;
}

interface BorrowLog {
  id: number;
  itemName: string;
  borrower: string;
  borrowDate: string;
  returnDate: string | null;
  purpose: string;
  status: "Active" | "Returned";
}

export default function InventoryPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);
  const [showBorrowLogs, setShowBorrowLogs] = useState(false);

  const inventory: InventoryItem[] = [
    {
      id: 1,
      name: "Incense Sticks",
      category: "Offerings",
      quantity: 50,
      status: "Available",
      location: "Storage Room A",
      lastUpdated: "2026-02-15",
    },
    {
      id: 2,
      name: "Prayer Cushions",
      category: "Equipment",
      quantity: 45,
      status: "Available",
      location: "Main Hall",
      lastUpdated: "2026-02-10",
    },
    {
      id: 3,
      name: "Sound System",
      category: "Equipment",
      quantity: 1,
      status: "Borrowed",
      location: "Community Center",
      lastUpdated: "2026-02-18",
    },
    {
      id: 4,
      name: "Flower Vases",
      category: "Offerings",
      quantity: 12,
      status: "Available",
      location: "Main Hall",
      lastUpdated: "2026-02-12",
    },
    {
      id: 5,
      name: "Meditation Mats",
      category: "Equipment",
      quantity: 35,
      status: "Available",
      location: "Meditation Room",
      lastUpdated: "2026-02-08",
    },
    {
      id: 6,
      name: "Candles",
      category: "Offerings",
      quantity: 8,
      status: "Low Stock",
      location: "Storage Room A",
      lastUpdated: "2026-02-16",
    },
    {
      id: 7,
      name: "Folding Chairs",
      category: "Furniture",
      quantity: 100,
      status: "Available",
      location: "Storage Room B",
      lastUpdated: "2026-02-05",
    },
    {
      id: 8,
      name: "Projector",
      category: "Equipment",
      quantity: 1,
      status: "Borrowed",
      location: "Dharma Hall",
      lastUpdated: "2026-02-17",
    },
  ];

  const borrowLogs: BorrowLog[] = [
    {
      id: 1,
      itemName: "Sound System",
      borrower: "John Doe",
      borrowDate: "2026-02-18",
      returnDate: null,
      purpose: "Vesak celebration setup",
      status: "Active",
    },
    {
      id: 2,
      itemName: "Projector",
      borrower: "Sarah Chen",
      borrowDate: "2026-02-17",
      returnDate: null,
      purpose: "Dharma class presentation",
      status: "Active",
    },
    {
      id: 3,
      itemName: "Folding Chairs",
      borrower: "Michael Wong",
      borrowDate: "2026-02-10",
      returnDate: "2026-02-11",
      purpose: "Community event",
      status: "Returned",
    },
    {
      id: 4,
      itemName: "Sound System",
      borrower: "Linda Tan",
      borrowDate: "2026-02-05",
      returnDate: "2026-02-07",
      purpose: "Meditation session",
      status: "Returned",
    },
  ];

  const filteredInventory = inventory.filter((item) =>
    item.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Available":
        return "bg-green-100 text-green-700";
      case "Borrowed":
        return "bg-yellow-100 text-yellow-700";
      case "Low Stock":
        return "bg-red-100 text-red-700";
      default:
        return "bg-gray-100 text-gray-700";
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "Available":
        return <CheckCircle size={16} className="text-green-600" />;
      case "Low Stock":
        return <AlertCircle size={16} className="text-red-600" />;
      default:
        return null;
    }
  };

  const lowStockItems = inventory.filter((item) => item.status === "Low Stock");
  const borrowedItems = inventory.filter((item) => item.status === "Borrowed");

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl text-[#8B0000] mb-2">Inventory Management</h1>
          <p className="text-gray-600">
            Track temple items, equipment, and borrowing logs
          </p>
        </div>
        <div className="flex gap-3">
          <Button
            onClick={() => setShowBorrowLogs(true)}
            className="bg-[#8B0000] hover:bg-[#660000] text-white px-6 py-6 rounded-xl"
          >
            <Package size={20} className="mr-2" />
            Borrow Logs
          </Button>
          <Button className="bg-[#F4A024] hover:bg-[#d88e1f] text-white px-6 py-6 rounded-xl">
            <Plus size={20} className="mr-2" />
            Add Item
          </Button>
        </div>
      </div>

      {/* Alert Cards */}
      {(lowStockItems.length > 0 || borrowedItems.length > 0) && (
        <div className="grid md:grid-cols-2 gap-6">
          {lowStockItems.length > 0 && (
            <Card className="p-6 rounded-2xl shadow-lg bg-red-50 border border-red-200">
              <div className="flex items-start space-x-3">
                <AlertCircle className="text-red-600 flex-shrink-0" size={24} />
                <div>
                  <h3 className="text-red-800 mb-2">Low Stock Alert</h3>
                  <p className="text-sm text-red-700">
                    {lowStockItems.length} item(s) running low on stock. Please
                    restock soon.
                  </p>
                  <div className="mt-2 space-y-1">
                    {lowStockItems.map((item) => (
                      <p key={item.id} className="text-xs text-red-600">
                        • {item.name} ({item.quantity} remaining)
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            </Card>
          )}
          {borrowedItems.length > 0 && (
            <Card className="p-6 rounded-2xl shadow-lg bg-yellow-50 border border-yellow-200">
              <div className="flex items-start space-x-3">
                <Package className="text-yellow-600 flex-shrink-0" size={24} />
                <div>
                  <h3 className="text-yellow-800 mb-2">Currently Borrowed</h3>
                  <p className="text-sm text-yellow-700">
                    {borrowedItems.length} item(s) currently on loan
                  </p>
                  <div className="mt-2 space-y-1">
                    {borrowedItems.map((item) => (
                      <p key={item.id} className="text-xs text-yellow-600">
                        • {item.name} - {item.location}
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid md:grid-cols-4 gap-6">
        <Card className="p-6 rounded-2xl shadow-lg bg-white">
          <div className="text-center">
            <p className="text-3xl text-gray-800 mb-1">{inventory.length}</p>
            <p className="text-sm text-gray-600">Total Items</p>
          </div>
        </Card>
        <Card className="p-6 rounded-2xl shadow-lg bg-white">
          <div className="text-center">
            <p className="text-3xl text-green-600 mb-1">
              {inventory.filter((i) => i.status === "Available").length}
            </p>
            <p className="text-sm text-gray-600">Available</p>
          </div>
        </Card>
        <Card className="p-6 rounded-2xl shadow-lg bg-white">
          <div className="text-center">
            <p className="text-3xl text-yellow-600 mb-1">
              {borrowedItems.length}
            </p>
            <p className="text-sm text-gray-600">Borrowed</p>
          </div>
        </Card>
        <Card className="p-6 rounded-2xl shadow-lg bg-white">
          <div className="text-center">
            <p className="text-3xl text-red-600 mb-1">{lowStockItems.length}</p>
            <p className="text-sm text-gray-600">Low Stock</p>
          </div>
        </Card>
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
            placeholder="Search inventory items..."
            className="pl-10 rounded-xl"
          />
        </div>
      </Card>

      {/* Inventory Table */}
      <Card className="rounded-2xl shadow-lg bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-[#F6F4EC]">
                <TableHead>Item Name</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Quantity</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Last Updated</TableHead>
                <TableHead>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredInventory.map((item) => (
                <TableRow key={item.id} className="hover:bg-[#F6F4EC]">
                  <TableCell className="text-gray-800">{item.name}</TableCell>
                  <TableCell>
                    <Badge className="bg-[#F4A024] text-white rounded-lg">
                      {item.category}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-gray-800">{item.quantity}</TableCell>
                  <TableCell>
                    <div className="flex items-center space-x-2">
                      {getStatusIcon(item.status)}
                      <Badge
                        className={`${getStatusColor(item.status)} rounded-lg`}
                      >
                        {item.status}
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-gray-600">
                    {item.location}
                  </TableCell>
                  <TableCell className="text-sm text-gray-600">
                    {new Date(item.lastUpdated).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      onClick={() => setSelectedItem(item)}
                      className="bg-[#F4A024] hover:bg-[#d88e1f] text-white rounded-lg"
                    >
                      Manage
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Borrow Logs Modal */}
      <Dialog open={showBorrowLogs} onOpenChange={setShowBorrowLogs}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-2xl text-[#8B0000]">
              Borrowing History
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {borrowLogs.map((log) => (
              <Card
                key={log.id}
                className="p-4 rounded-xl bg-[#F6F4EC] hover:bg-[#ede9dd] transition-colors"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center space-x-3 mb-2">
                      <h3 className="text-gray-800">{log.itemName}</h3>
                      <Badge
                        className={`rounded-lg ${
                          log.status === "Active"
                            ? "bg-yellow-100 text-yellow-700"
                            : "bg-green-100 text-green-700"
                        }`}
                      >
                        {log.status}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-sm text-gray-600">
                      <p>
                        <span className="text-gray-500">Borrower:</span>{" "}
                        {log.borrower}
                      </p>
                      <p>
                        <span className="text-gray-500">Purpose:</span>{" "}
                        {log.purpose}
                      </p>
                      <p>
                        <span className="text-gray-500">Borrow Date:</span>{" "}
                        {new Date(log.borrowDate).toLocaleDateString()}
                      </p>
                      <p>
                        <span className="text-gray-500">Return Date:</span>{" "}
                        {log.returnDate
                          ? new Date(log.returnDate).toLocaleDateString()
                          : "Not returned yet"}
                      </p>
                    </div>
                  </div>
                  {log.status === "Active" && (
                    <Button
                      size="sm"
                      className="bg-green-600 hover:bg-green-700 text-white rounded-lg"
                    >
                      Mark Returned
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
