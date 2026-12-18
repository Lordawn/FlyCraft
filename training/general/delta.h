struct DeltaCell{U id;Cell cell;};
struct ChangeList{U n;DeltaCell entries[4096];};
