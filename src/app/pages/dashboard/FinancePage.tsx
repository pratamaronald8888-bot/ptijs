import { useState } from "react";
import {
  DollarSign,
  TrendingUp,
  TrendingDown,
  Download,
  Plus,
  Search,
  Filter,
} from "lucide-react";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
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
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

interface Transaction {
  id: number;
  date: string;
  description: string;
  type: "income" | "expense";
  category: string;
  amount: number;
}

export default function FinancePage() {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterType, setFilterType] = useState("all");

  const chartData = [
    { month: "Aug", income: 38500000, expense: 28000000 },
    { month: "Sep", income: 42000000, expense: 31500000 },
    { month: "Oct", income: 45200000, expense: 33000000 },
    { month: "Nov", income: 48700000, expense: 35200000 },
    { month: "Dec", income: 52300000, expense: 38500000 },
    { month: "Jan", income: 45500000, expense: 32000000 },
    { month: "Feb", income: 48900000, expense: 34200000 },
  ];

  const transactions: Transaction[] = [
    {
      id: 1,
      date: "2026-02-15",
      description: "Monthly donation from John Doe",
      type: "income",
      category: "Donation",
      amount: 2500000,
    },
    {
      id: 2,
      date: "2026-02-14",
      description: "Electricity bill payment",
      type: "expense",
      category: "Utilities",
      amount: 1200000,
    },
    {
      id: 3,
      date: "2026-02-12",
      description: "Vesak celebration donation",
      type: "income",
      category: "Event",
      amount: 5000000,
    },
    {
      id: 4,
      date: "2026-02-10",
      description: "Incense and offering supplies",
      type: "expense",
      category: "Supplies",
      amount: 850000,
    },
    {
      id: 5,
      date: "2026-02-08",
      description: "Anonymous donation",
      type: "income",
      category: "Donation",
      amount: 1000000,
    },
    {
      id: 6,
      date: "2026-02-05",
      description: "Temple maintenance and repairs",
      type: "expense",
      category: "Maintenance",
      amount: 3500000,
    },
    {
      id: 7,
      date: "2026-02-03",
      description: "Sunday dharma class donation",
      type: "income",
      category: "Event",
      amount: 750000,
    },
    {
      id: 8,
      date: "2026-02-01",
      description: "Food supplies for ceremonies",
      type: "expense",
      category: "Food",
      amount: 1800000,
    },
  ];

  const filteredTransactions = transactions.filter((transaction) => {
    const matchesSearch = transaction.description
      .toLowerCase()
      .includes(searchTerm.toLowerCase());
    const matchesType =
      filterType === "all" || transaction.type === filterType;
    return matchesSearch && matchesType;
  });

  const totalIncome = transactions
    .filter((t) => t.type === "income")
    .reduce((sum, t) => sum + t.amount, 0);

  const totalExpense = transactions
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + t.amount, 0);

  const balance = totalIncome - totalExpense;

  const formatCurrency = (amount: number) => {
    return `Rp ${(amount / 1000000).toFixed(1)}M`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl text-[#8B0000] mb-2">Finance Management (Kas)</h1>
          <p className="text-gray-600">
            Track income, expenses, and financial reports
          </p>
        </div>
        <div className="flex gap-3">
          <Button
            onClick={() => setIsAddModalOpen(true)}
            className="bg-[#F4A024] hover:bg-[#d88e1f] text-white px-6 py-6 rounded-xl"
          >
            <Plus size={20} className="mr-2" />
            Add Transaction
          </Button>
          <Button className="bg-[#8B0000] hover:bg-[#660000] text-white px-6 py-6 rounded-xl">
            <Download size={20} className="mr-2" />
            Export PDF
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid md:grid-cols-3 gap-6">
        <Card className="p-6 rounded-2xl shadow-lg bg-white">
          <div className="flex items-start justify-between mb-4">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-green-500 to-green-600 flex items-center justify-center">
              <TrendingUp size={24} className="text-white" />
            </div>
          </div>
          <h3 className="text-2xl text-gray-800 mb-1">
            {formatCurrency(totalIncome)}
          </h3>
          <p className="text-sm text-gray-600">Total Income</p>
        </Card>

        <Card className="p-6 rounded-2xl shadow-lg bg-white">
          <div className="flex items-start justify-between mb-4">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-red-500 to-red-600 flex items-center justify-center">
              <TrendingDown size={24} className="text-white" />
            </div>
          </div>
          <h3 className="text-2xl text-gray-800 mb-1">
            {formatCurrency(totalExpense)}
          </h3>
          <p className="text-sm text-gray-600">Total Expenses</p>
        </Card>

        <Card className="p-6 rounded-2xl shadow-lg bg-white">
          <div className="flex items-start justify-between mb-4">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#F4A024] to-[#d88e1f] flex items-center justify-center">
              <DollarSign size={24} className="text-white" />
            </div>
          </div>
          <h3 className="text-2xl text-gray-800 mb-1">
            {formatCurrency(balance)}
          </h3>
          <p className="text-sm text-gray-600">Current Balance</p>
        </Card>
      </div>

      {/* Income vs Expense Chart */}
      <Card className="p-6 rounded-2xl shadow-lg bg-white">
        <h2 className="text-xl text-[#8B0000] mb-6">Income vs Expense Trend</h2>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
            <XAxis dataKey="month" />
            <YAxis tickFormatter={(value) => `${value / 1000000}M`} />
            <Tooltip
              formatter={(value: number) => formatCurrency(value)}
              contentStyle={{
                backgroundColor: "white",
                borderRadius: "12px",
                border: "1px solid #e0e0e0",
              }}
            />
            <Legend />
            <Bar dataKey="income" fill="#F4A024" name="Income" radius={[8, 8, 0, 0]} />
            <Bar dataKey="expense" fill="#8B0000" name="Expense" radius={[8, 8, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      {/* Filters */}
      <Card className="p-4 rounded-2xl shadow-lg bg-white">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="relative flex-1">
            <Search
              className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
              size={20}
            />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search transactions..."
              className="pl-10 rounded-xl"
            />
          </div>
          <Select value={filterType} onValueChange={setFilterType}>
            <SelectTrigger className="w-full md:w-48 rounded-xl">
              <Filter size={20} className="mr-2" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Transactions</SelectItem>
              <SelectItem value="income">Income Only</SelectItem>
              <SelectItem value="expense">Expense Only</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </Card>

      {/* Transactions Table */}
      <Card className="rounded-2xl shadow-lg bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-[#F6F4EC]">
                <TableHead>Date</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredTransactions.map((transaction) => (
                <TableRow key={transaction.id} className="hover:bg-[#F6F4EC]">
                  <TableCell className="text-gray-800">
                    {new Date(transaction.date).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </TableCell>
                  <TableCell className="text-gray-800">
                    {transaction.description}
                  </TableCell>
                  <TableCell>
                    <Badge
                      className={`rounded-lg ${
                        transaction.type === "income"
                          ? "bg-green-100 text-green-700"
                          : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {transaction.category}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge
                      className={`rounded-lg ${
                        transaction.type === "income"
                          ? "bg-green-600 text-white"
                          : "bg-red-600 text-white"
                      }`}
                    >
                      {transaction.type === "income" ? "Income" : "Expense"}
                    </Badge>
                  </TableCell>
                  <TableCell
                    className={`text-right ${
                      transaction.type === "income"
                        ? "text-green-600"
                        : "text-red-600"
                    }`}
                  >
                    {transaction.type === "income" ? "+" : "-"}
                    {formatCurrency(transaction.amount)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Add Transaction Modal */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent className="max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-2xl text-[#8B0000]">
              Add New Transaction
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="trans-date">Date</Label>
              <Input id="trans-date" type="date" className="rounded-xl" />
            </div>
            <div>
              <Label htmlFor="trans-type">Type</Label>
              <Select>
                <SelectTrigger className="rounded-xl">
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="income">Income</SelectItem>
                  <SelectItem value="expense">Expense</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="trans-category">Category</Label>
              <Select>
                <SelectTrigger className="rounded-xl">
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="donation">Donation</SelectItem>
                  <SelectItem value="event">Event</SelectItem>
                  <SelectItem value="utilities">Utilities</SelectItem>
                  <SelectItem value="supplies">Supplies</SelectItem>
                  <SelectItem value="maintenance">Maintenance</SelectItem>
                  <SelectItem value="food">Food</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="trans-description">Description</Label>
              <Input
                id="trans-description"
                placeholder="Enter description"
                className="rounded-xl"
              />
            </div>
            <div>
              <Label htmlFor="trans-amount">Amount (Rp)</Label>
              <Input
                id="trans-amount"
                type="number"
                placeholder="0"
                className="rounded-xl"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              onClick={() => setIsAddModalOpen(false)}
              className="bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-xl"
            >
              Cancel
            </Button>
            <Button className="bg-[#F4A024] hover:bg-[#d88e1f] text-white rounded-xl">
              Add Transaction
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
