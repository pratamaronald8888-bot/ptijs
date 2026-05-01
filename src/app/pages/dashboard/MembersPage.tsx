import { useState } from "react";
import { Search, UserPlus, Mail, Phone, DollarSign, Calendar } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";

interface Member {
  id: number;
  name: string;
  email: string;
  phone: string;
  tags: string[];
  totalDonation: number;
  lastDonation: string;
  joinDate: string;
}

export default function MembersPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [filterTag, setFilterTag] = useState("all");
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);

  const members: Member[] = [
    {
      id: 1,
      name: "John Doe",
      email: "john.doe@email.com",
      phone: "+62 812-3456-7890",
      tags: ["Donor", "Committee"],
      totalDonation: 15000000,
      lastDonation: "2026-02-15",
      joinDate: "2024-03-12",
    },
    {
      id: 2,
      name: "Sarah Chen",
      email: "sarah.chen@email.com",
      phone: "+62 813-4567-8901",
      tags: ["Volunteer", "Donor"],
      totalDonation: 5000000,
      lastDonation: "2026-02-10",
      joinDate: "2024-08-20",
    },
    {
      id: 3,
      name: "Michael Wong",
      email: "michael.wong@email.com",
      phone: "+62 815-5678-9012",
      tags: ["Donor"],
      totalDonation: 25000000,
      lastDonation: "2026-02-18",
      joinDate: "2023-06-15",
    },
    {
      id: 4,
      name: "Linda Tan",
      email: "linda.tan@email.com",
      phone: "+62 816-6789-0123",
      tags: ["Committee", "Volunteer"],
      totalDonation: 8000000,
      lastDonation: "2026-02-05",
      joinDate: "2024-01-10",
    },
    {
      id: 5,
      name: "David Lim",
      email: "david.lim@email.com",
      phone: "+62 817-7890-1234",
      tags: ["Donor", "Volunteer"],
      totalDonation: 12000000,
      lastDonation: "2026-02-12",
      joinDate: "2023-11-03",
    },
    {
      id: 6,
      name: "Angela Wijaya",
      email: "angela.w@email.com",
      phone: "+62 818-8901-2345",
      tags: ["Volunteer"],
      totalDonation: 2000000,
      lastDonation: "2026-01-28",
      joinDate: "2025-05-22",
    },
  ];

  const donationHistory = [
    { date: "2026-02-15", amount: 2500000, type: "Monthly Donation" },
    { date: "2026-01-15", amount: 2500000, type: "Monthly Donation" },
    { date: "2025-12-25", amount: 5000000, type: "Vesak Donation" },
    { date: "2025-12-15", amount: 2500000, type: "Monthly Donation" },
    { date: "2025-11-15", amount: 2500000, type: "Monthly Donation" },
  ];

  const filteredMembers = members.filter((member) => {
    const matchesSearch =
      member.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      member.email.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesTag =
      filterTag === "all" || member.tags.includes(filterTag);
    return matchesSearch && matchesTag;
  });

  const getTagColor = (tag: string) => {
    switch (tag) {
      case "Donor":
        return "bg-[#F4A024] text-white";
      case "Volunteer":
        return "bg-blue-600 text-white";
      case "Committee":
        return "bg-[#8B0000] text-white";
      default:
        return "bg-gray-600 text-white";
    }
  };

  const formatCurrency = (amount: number) => {
    return `Rp ${(amount / 1000000).toFixed(1)}M`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl text-[#8B0000] mb-2">Members & Donors</h1>
          <p className="text-gray-600">
            Manage temple members, volunteers, and donor information
          </p>
        </div>
        <Button className="bg-[#F4A024] hover:bg-[#d88e1f] text-white px-6 py-6 rounded-xl">
          <UserPlus size={20} className="mr-2" />
          Add Member
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid md:grid-cols-4 gap-6">
        <Card className="p-6 rounded-2xl shadow-lg bg-white">
          <div className="text-center">
            <p className="text-3xl text-gray-800 mb-1">{members.length}</p>
            <p className="text-sm text-gray-600">Total Members</p>
          </div>
        </Card>
        <Card className="p-6 rounded-2xl shadow-lg bg-white">
          <div className="text-center">
            <p className="text-3xl text-gray-800 mb-1">
              {members.filter((m) => m.tags.includes("Donor")).length}
            </p>
            <p className="text-sm text-gray-600">Active Donors</p>
          </div>
        </Card>
        <Card className="p-6 rounded-2xl shadow-lg bg-white">
          <div className="text-center">
            <p className="text-3xl text-gray-800 mb-1">
              {members.filter((m) => m.tags.includes("Volunteer")).length}
            </p>
            <p className="text-sm text-gray-600">Volunteers</p>
          </div>
        </Card>
        <Card className="p-6 rounded-2xl shadow-lg bg-white">
          <div className="text-center">
            <p className="text-3xl text-gray-800 mb-1">
              {members.filter((m) => m.tags.includes("Committee")).length}
            </p>
            <p className="text-sm text-gray-600">Committee</p>
          </div>
        </Card>
      </div>

      {/* Search and Filter */}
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
              placeholder="Search members by name or email..."
              className="pl-10 rounded-xl"
            />
          </div>
          <Select value={filterTag} onValueChange={setFilterTag}>
            <SelectTrigger className="w-full md:w-48 rounded-xl">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Members</SelectItem>
              <SelectItem value="Donor">Donors Only</SelectItem>
              <SelectItem value="Volunteer">Volunteers Only</SelectItem>
              <SelectItem value="Committee">Committee Only</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </Card>

      {/* Members Table */}
      <Card className="rounded-2xl shadow-lg bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-[#F6F4EC]">
                <TableHead>Name</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Tags</TableHead>
                <TableHead>Total Donation</TableHead>
                <TableHead>Last Donation</TableHead>
                <TableHead>Member Since</TableHead>
                <TableHead>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredMembers.map((member) => (
                <TableRow key={member.id} className="hover:bg-[#F6F4EC]">
                  <TableCell>
                    <div>
                      <p className="text-gray-800">{member.name}</p>
                      <p className="text-xs text-gray-600">{member.email}</p>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center text-sm text-gray-600">
                      <Phone size={14} className="mr-1 text-[#F4A024]" />
                      {member.phone}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {member.tags.map((tag) => (
                        <Badge
                          key={tag}
                          className={`${getTagColor(tag)} rounded-lg text-xs`}
                        >
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="text-gray-800">
                    {formatCurrency(member.totalDonation)}
                  </TableCell>
                  <TableCell className="text-sm text-gray-600">
                    {new Date(member.lastDonation).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="text-sm text-gray-600">
                    {new Date(member.joinDate).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      onClick={() => setSelectedMember(member)}
                      className="bg-[#F4A024] hover:bg-[#d88e1f] text-white rounded-lg"
                    >
                      View Details
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Member Detail Modal */}
      <Dialog
        open={!!selectedMember}
        onOpenChange={() => setSelectedMember(null)}
      >
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl">
          {selectedMember && (
            <>
              <DialogHeader>
                <DialogTitle className="text-2xl text-[#8B0000]">
                  Member Details
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-6">
                {/* Basic Info */}
                <Card className="p-6 rounded-xl bg-[#F6F4EC]">
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <h3 className="text-xl text-gray-800 mb-2">
                        {selectedMember.name}
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {selectedMember.tags.map((tag) => (
                          <Badge
                            key={tag}
                            className={`${getTagColor(tag)} rounded-lg`}
                          >
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="space-y-2 text-sm">
                    <div className="flex items-center text-gray-600">
                      <Mail size={16} className="mr-2 text-[#F4A024]" />
                      {selectedMember.email}
                    </div>
                    <div className="flex items-center text-gray-600">
                      <Phone size={16} className="mr-2 text-[#F4A024]" />
                      {selectedMember.phone}
                    </div>
                    <div className="flex items-center text-gray-600">
                      <Calendar size={16} className="mr-2 text-[#F4A024]" />
                      Member since{" "}
                      {new Date(selectedMember.joinDate).toLocaleDateString()}
                    </div>
                  </div>
                </Card>

                {/* Donation Summary */}
                <div>
                  <h3 className="text-lg text-[#8B0000] mb-3">
                    Donation Summary
                  </h3>
                  <div className="grid grid-cols-2 gap-4">
                    <Card className="p-4 rounded-xl bg-gradient-to-br from-[#F4A024] to-[#d88e1f] text-white">
                      <p className="text-sm mb-1">Total Contribution</p>
                      <p className="text-2xl">
                        {formatCurrency(selectedMember.totalDonation)}
                      </p>
                    </Card>
                    <Card className="p-4 rounded-xl bg-gradient-to-br from-[#8B0000] to-[#660000] text-white">
                      <p className="text-sm mb-1">Last Donation</p>
                      <p className="text-2xl">
                        {new Date(
                          selectedMember.lastDonation
                        ).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })}
                      </p>
                    </Card>
                  </div>
                </div>

                {/* Donation History */}
                <div>
                  <h3 className="text-lg text-[#8B0000] mb-3">
                    Donation History
                  </h3>
                  <div className="space-y-2">
                    {donationHistory.map((donation, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between p-3 bg-[#F6F4EC] rounded-xl"
                      >
                        <div>
                          <p className="text-sm text-gray-800">
                            {donation.type}
                          </p>
                          <p className="text-xs text-gray-600">
                            {new Date(donation.date).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="flex items-center text-[#F4A024]">
                          <DollarSign size={16} />
                          <span className="text-sm">
                            {formatCurrency(donation.amount)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
