class CollectionSystem:
    def __init__(self):
        self.captured = []  # list of {"name": ..., "period": ...}
        self.research_points = 0

    def add(self, name, period):
        # Check for duplicates
        for c in self.captured:
            if c["name"] == name:
                # Already have it, just give bonus points
                self.research_points += 1
                return False

        self.captured.append({"name": name, "period": period})
        self.research_points += 3
        return True

    def get_all(self):
        return list(self.captured)

    def get_by_period(self, period):
        return [c for c in self.captured if c["period"] == period]

    def count(self):
        return len(self.captured)

    def count_by_period(self, period):
        return len(self.get_by_period(period))

    def has(self, name):
        return any(c["name"] == name for c in self.captured)

    def get_research_points(self):
        return self.research_points

    def spend_points(self, amount):
        if self.research_points >= amount:
            self.research_points -= amount
            return True
        return False

    def to_dict(self):
        return {"captured": self.captured, "research_points": self.research_points}

    def from_dict(self, data):
        self.captured = data.get("captured", [])
        self.research_points = data.get("research_points", 0)
