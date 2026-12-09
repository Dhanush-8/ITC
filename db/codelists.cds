namespace itc.migration;

entity CodeListValues {
    key typeName    : String(100);
    key code        : String(50);
        description : String(255);
        namespace   : String(100);
        builtInType : String(20);
}
